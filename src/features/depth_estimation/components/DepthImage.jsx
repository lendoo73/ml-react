import { useEffect, useMemo, useRef, useState } from "react";
import { ImageInputPanel } from "../../../components/ui/ImageInputPanel.jsx";
import { getRandomImageUrl } from "../../../services/mediaService.js";
import { colorizeDepthMap } from "../utils/depthMap.js";
import { DepthController } from "./DepthController.jsx";
import { DepthMeasurement } from "./DepthMeasurement.jsx";
import { DepthOverlay } from "./DepthOverlay.jsx";

export const DepthImage = ({ model, endpoint, searchTerms, depthRange, onDepthRangeChange, onDepthMaximum, maxLimit }) => {
    const [file, setFile] = useState(null);
    const [fileUrl, setFileUrl] = useState("");
    const [imageUrl, setImageUrl] = useState("");
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const fileUrlRef = useRef("");
    const depthCanvas = useMemo(() => result ? colorizeDepthMap(result, depthRange).canvas : null, [result, depthRange]);

    useEffect(() => () => {
        if (fileUrlRef.current) URL.revokeObjectURL(fileUrlRef.current);
    }, []);

    const setFileSource = (nextFile) => {
        if (fileUrlRef.current) URL.revokeObjectURL(fileUrlRef.current);
        fileUrlRef.current = nextFile ? URL.createObjectURL(nextFile) : "";
        setFileUrl(fileUrlRef.current);
        setFile(nextFile);
    };
    const handleResult = (response, source) => {
        try {
            const { prediction: nextResult, maximum } = colorizeDepthMap(response, depthRange);
            if (maximum <= 0) throw new Error(model.errors.invalidResponse);
            onDepthMaximum(maximum);
            setResult(nextResult);
            setError("");
            if (source instanceof File) {
                setFileSource(source);
                setImageUrl("");
            } else {
                setFileSource(null);
                setImageUrl(source);
            }
        } catch {
            setResult(null);
            setError(model.errors.invalidResponse);
        }
    };
    const clear = () => {
        setResult(null);
        setError("");
    };
    return (
        <section className="space-y-5">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                <ImageInputPanel
                    model={model}
                    file={file}
                    onFileSelect={(nextFile) => { clear(); setFileSource(nextFile); setImageUrl(""); }}
                    imageUrl={imageUrl}
                    setImageUrl={(url) => { clear(); setFileSource(null); setImageUrl(url); }}
                    fileEndpoint={endpoint}
                    urlEndpoint={endpoint}
                    queryParamName="source"
                    queryParams={{ output: "json" }}
                    onResult={handleResult}
                    onPredictionStart={clear}
                    onError={setError}
                    validateFile={(value) => ["image/jpeg", "image/png", "image/webp"].includes(value.type) ? "" : model.errors.invalidImage}
                    validateUrl={(url) => ["http:", "https:"].includes(url.protocol) ? "" : model.errors.invalidUrl}
                    networkErrorLabel={model.errors.requestUnavailable}
                    randomImageLabel={model.samples.imageLabel}
                    randomImageLoadingLabel={model.samples.imageLoadingLabel}
                    randomClassLabel={model.samples.subject}
                    onRandomImage={async () => {
                        const selection = await getRandomImageUrl(model, searchTerms);
                        return { ...selection, query: model.samples.subjects[searchTerms.indexOf(selection.query)] };
                    }}
                />
            </div>
            {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
            {result ? (
                <DepthController model={model} depthRange={depthRange} onDepthRangeChange={onDepthRangeChange} maxLimit={maxLimit} media={({ showDepth, opacity, isFullscreen }) => (
                    <DepthMeasurement prediction={result} labels={model.result} className={`relative mx-auto overflow-hidden bg-black ${isFullscreen ? "h-dvh w-dvw" : "w-full max-w-5xl rounded-xl"}`}>
                        <img src={fileUrl || imageUrl} alt={model.result.sourceAlt} className={isFullscreen ? "block h-full w-full object-contain" : "block h-auto max-h-[75vh] w-full object-contain"} />
                        {showDepth ? <DepthOverlay canvas={depthCanvas} label={model.result.depthAlt} opacity={opacity} /> : null}
                    </DepthMeasurement>
                )} />
            ) : null}
        </section>
    );
};
