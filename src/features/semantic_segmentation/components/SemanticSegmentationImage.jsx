import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImageInputPanel } from "../../../components/ui/ImageInputPanel.jsx";
import { PredictionController } from "../../../components/ui/PredictionController.jsx";
import { Checkbox } from "../../../components/ui/Checkbox.jsx";
import { API_URL } from "../../../config/settings.js";
import { useLanguage } from "../../../context/useLanguage.js";
import { getRandomImageUrl } from "../../../services/mediaService.js";
import {
    createSemanticMaskCanvas,
    getSemanticClassEntries,
    normalizeSemanticPrediction,
    semanticPredictionContainsClass,
} from "../utils/semanticSegmentationUtils.js";
import { decodeSemanticPngResponse } from "../utils/decodeSemanticPngResponse.js";

export const SemanticSegmentationImage = ({ model, dataset, output = "json" }) => {
    const { t } = useLanguage();
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const filePreviewRef = useRef({ file: null, url: "" });
    const [file, setFile] = useState(null);
    const [filePreviewUrl, setFilePreviewUrl] = useState("");
    const [imageUrl, setImageUrl] = useState("");
    const [prediction, setPrediction] = useState(null);
    const [maskCanvas, setMaskCanvas] = useState(null);
    const [showMask, setShowMask] = useState(true);
    const [maskOpacity, setMaskOpacity] = useState(0.55);
    const [visibleClassIds, setVisibleClassIds] = useState(() => new Set());
    const [randomClass, setRandomClass] = useState("");
    const [error, setError] = useState("");
    const [isFullscreen, setIsFullscreen] = useState(false);
    useEffect(() => () => {
        if (filePreviewRef.current.url) URL.revokeObjectURL(filePreviewRef.current.url);
    }, []);

    useEffect(() => {
        const onFullscreenChange = () => {
            setIsFullscreen(document.fullscreenElement === containerRef.current);
        };
        document.addEventListener("fullscreenchange", onFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !prediction) return;

        canvas.width = prediction.width;
        canvas.height = prediction.height;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (showMask && maskCanvas) {
            context.globalAlpha = maskOpacity;
            context.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);
            context.globalAlpha = 1;
        }
    }, [maskCanvas, maskOpacity, prediction, showMask]);

    const handlePredictionStart = useCallback(() => {
        setError("");
        setPrediction(null);
        setMaskCanvas(null);
        setVisibleClassIds(new Set());
        setShowMask(true);
    }, []);

    const setSourceFile = useCallback((nextFile) => {
        if (filePreviewRef.current.file !== nextFile) {
            if (filePreviewRef.current.url) URL.revokeObjectURL(filePreviewRef.current.url);
            const previewUrl = nextFile ? URL.createObjectURL(nextFile) : "";
            filePreviewRef.current = { file: nextFile, url: previewUrl };
            setFilePreviewUrl(previewUrl);
        }
        setFile(nextFile);
    }, []);

    const handleResult = useCallback((nextResponse, source) => {
        const nextPrediction = normalizeSemanticPrediction(nextResponse);
        if (!Array.isArray(nextPrediction?.class_map) || !nextPrediction?.class_names) {
            setError(model.errors.invalidResponse);
            return;
        }

        let nextVisibleClassIds;
        let nextMaskCanvas;
        try {
            nextVisibleClassIds = new Set(
                getSemanticClassEntries(nextPrediction, dataset.classes).map(({ id }) => id)
            );
            nextMaskCanvas = createSemanticMaskCanvas(nextPrediction, nextVisibleClassIds);
        } catch {
            setError(model.errors.invalidResponse);
            return;
        }

        setError("");
        setPrediction(nextPrediction);
        setMaskCanvas(nextMaskCanvas);
        setVisibleClassIds(nextVisibleClassIds);
        setShowMask(true);
        const sourceFile = source instanceof File ? source : null;
        setSourceFile(sourceFile);
        setImageUrl(sourceFile ? "" : String(source ?? ""));
    }, [dataset.classes, model.errors.invalidResponse, setSourceFile]);

    const handleSourceChange = (nextFile) => {
        setSourceFile(nextFile);
        setImageUrl("");
        setPrediction(null);
        setMaskCanvas(null);
        setVisibleClassIds(new Set());
        setShowMask(true);
        setRandomClass("");
        setError("");
    };

    const handleUrlChange = (value) => {
        setImageUrl(value);
        setSourceFile(null);
        setPrediction(null);
        setMaskCanvas(null);
        setVisibleClassIds(new Set());
        setShowMask(true);
        setError("");
    };

    const imageSource = filePreviewUrl || imageUrl;
    const classEntries = useMemo(
        () => getSemanticClassEntries(prediction, dataset.classes),
        [dataset.classes, prediction],
    );
    const randomClassMatched = useMemo(() => (
        randomClass && prediction
            ? semanticPredictionContainsClass(prediction, randomClass, dataset.classes)
            : undefined
    ), [dataset.classes, prediction, randomClass]);
    const endpoint = `${API_URL}/api/semantic_segmentation/predict`;
    const allClassIds = classEntries.map(({ id }) => id);
    const setVisibleClasses = (nextClassIds) => {
        const nextVisibleClassIds = new Set(nextClassIds);
        let nextMaskCanvas = null;
        try {
            if (prediction && nextVisibleClassIds.size > 0) {
                nextMaskCanvas = createSemanticMaskCanvas(prediction, nextVisibleClassIds);
            }
        } catch (maskError) {
            setError(maskError.message);
            return;
        }
        setVisibleClassIds(nextVisibleClassIds);
        setMaskCanvas(nextMaskCanvas);
    };
    const handleClassVisibilityChange = (classId, checked) => {
        const nextVisibleClassIds = new Set(visibleClassIds);
        if (checked) nextVisibleClassIds.add(classId);
        else nextVisibleClassIds.delete(classId);
        setVisibleClasses(nextVisibleClassIds);
    };
    const toggleFullscreen = async () => {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await containerRef.current?.requestFullscreen();
    };

    return (
        <section className="space-y-5">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                <ImageInputPanel
                    model={model}
                    file={file}
                    onFileSelect={handleSourceChange}
                    imageUrl={imageUrl}
                    setImageUrl={handleUrlChange}
                    fileEndpoint={endpoint}
                    urlEndpoint={endpoint}
                    queryParamName="source"
                    queryParams={{ model: model.apiModel, output }}
                    responseParser={output === "class_map" ? decodeSemanticPngResponse : undefined}
                    onResult={handleResult}
                    randomImageLabel={model.samples.imageLabel}
                    randomImageLoadingLabel={model.samples.imageLoadingLabel}
                    onRandomImage={() => getRandomImageUrl(model)}
                    onPredictionStart={handlePredictionStart}
                    randomClassLabel={t("ui.randomClass")}
                    randomClassMatched={randomClassMatched}
                    onRandomClassChange={setRandomClass}
                />
            </div>
            {error ? <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p> : null}
            {prediction ? (
                <div className="space-y-6">
                    <PredictionController
                        containerRef={containerRef}
                        isFullscreen={isFullscreen}
                        onToggleFullscreen={toggleFullscreen}
                        className="grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem]"
                        mediaClassName={isFullscreen ? "flex h-full w-full items-center justify-center" : ""}
                        media={(
                            <div
                                className={`relative mx-auto w-full overflow-hidden bg-black ${isFullscreen
                                    ? "max-w-none rounded-none"
                                    : "max-w-5xl rounded-xl"}`}
                                style={{
                                    aspectRatio: `${prediction.width} / ${prediction.height}`,
                                    width: isFullscreen
                                        ? `min(100vw, calc(100dvh * ${prediction.width / prediction.height}))`
                                        : undefined,
                                }}
                            >
                                <img
                                    src={imageSource}
                                    alt={model.imageResult.alt}
                                    className="absolute inset-0 h-full w-full object-contain"
                                />
                                <canvas
                                    ref={canvasRef}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 h-full w-full"
                                />
                            </div>
                        )}
                        modelSections={[
                            {
                                id: "mask-visibility",
                                title: model.imageResult.maskVisibility,
                                content: (
                                    <Checkbox
                                        checked={showMask}
                                        onChange={(event) => setShowMask(event.target.checked)}
                                        className="text-sm"
                                    >
                                        <span>{model.imageResult.showOverlay}</span>
                                    </Checkbox>
                                ),
                            },
                            {
                                id: "predicted-classes",
                                title: model.imageResult.semanticClasses,
                                content: (
                                    <div className="space-y-3">
                                        <div className="flex justify-between gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setVisibleClasses(allClassIds)}
                                                className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
                                            >
                                                {t("ui.selectAll")}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setVisibleClasses([])}
                                                className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
                                            >
                                                {t("ui.clearAll")}
                                            </button>
                                        </div>
                                        {classEntries.length > 0 ? (
                                            <ul className="max-h-64 space-y-2 overflow-y-auto">
                                                {classEntries.map((entry) => (
                                                    <li key={entry.id} className="flex items-center gap-2">
                                                        <Checkbox
                                                            checked={visibleClassIds.has(entry.id)}
                                                            onChange={(event) => handleClassVisibilityChange(
                                                                entry.id,
                                                                event.target.checked,
                                                            )}
                                                            className={`min-w-0 flex-1 rounded-lg px-2 py-1.5 ${visibleClassIds.has(entry.id) ? "" : "opacity-50"}`}
                                                            checkboxClassName="shrink-0"
                                                        >
                                                            <span className="flex min-w-0 items-center gap-2">
                                                                <span
                                                                    aria-hidden="true"
                                                                    className="h-3 w-3 shrink-0 rounded-sm"
                                                                    style={{ backgroundColor: `rgb(${entry.color.join(",")})` }}
                                                                />
                                                                <span className="truncate">{entry.name}</span>
                                                            </span>
                                                        </Checkbox>
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                                {t("ui.noClassesDetected")}
                                            </p>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                id: "annotation-options",
                                title: model.imageResult.annotationOptions,
                                content: (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2 text-sm">
                                            <label htmlFor={`${model.id}-mask-opacity`}>
                                                {model.imageResult.overlayOpacity}
                                            </label>
                                            <span className="tabular-nums text-gray-500 dark:text-gray-400">
                                                {Math.round(maskOpacity * 100)}%
                                            </span>
                                        </div>
                                        <input
                                            id={`${model.id}-mask-opacity`}
                                            type="range"
                                            min="0"
                                            max="1"
                                            step="0.05"
                                            value={maskOpacity}
                                            onChange={(event) => setMaskOpacity(Number(event.target.value))}
                                            className="w-full accent-blue-600"
                                            aria-label={model.imageResult.overlayOpacity}
                                        />
                                    </div>
                                ),
                            },
                        ]}
                    />
                </div>
            ) : null}
        </section>
    );
};
