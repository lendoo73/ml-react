import { useEffect, useMemo, useRef, useState } from "react";
import { SubHeader } from "../../../components/SubHeader.jsx";
import { FixedSpinner } from "../../../components/ui/FixedSpinner.jsx";
import { UrlInput } from "../../../components/ui/UrlInput.jsx";
import { VideoUploader } from "../../../components/ui/VideoUploader.jsx";
import { getRandomVideoUrl } from "../../../services/mediaService.js";
import { colorizeDepthMap, inspectDepthMap } from "../utils/depthMap.js";
import { decodeDepthVideoFrame, readDepthVideoStream } from "../utils/readDepthVideoStream.js";
import { DepthController } from "./DepthController.jsx";
import { DepthMeasurement } from "./DepthMeasurement.jsx";
import { DepthOverlay } from "./DepthOverlay.jsx";

export const DepthVideo = ({ model, endpoint, searchTerms, depthRange, onDepthRangeChange, onDepthMaximum, maxLimit }) => {
    const videoRef = useRef(null);
    const objectUrlRef = useRef("");
    const currentFrameRef = useRef(null);
    const frameRequestRef = useRef(0);
    const [file, setFile] = useState(null);
    const [url, setUrl] = useState("");
    const [source, setSource] = useState("");
    const [frames, setFrames] = useState([]);
    const [prediction, setPrediction] = useState(null);
    const [loading, setLoading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState("");
    const depthCanvas = useMemo(() => prediction ? colorizeDepthMap(prediction, depthRange).canvas : null, [prediction, depthRange]);

    useEffect(() => () => {
        frameRequestRef.current += 1;
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    }, []);

    const showFrame = async (frame) => {
        if (currentFrameRef.current === frame) return;
        currentFrameRef.current = frame;
        const requestId = ++frameRequestRef.current;
        try {
            const prediction = await decodeDepthVideoFrame(frame);
            if (frameRequestRef.current !== requestId) return;
            colorizeDepthMap(prediction, depthRange);
            setPrediction(prediction);
            setError("");
        } catch {
            if (frameRequestRef.current !== requestId) return;
            currentFrameRef.current = null;
            setPrediction(null);
            setError(model.errors.invalidResponse);
        }
    };

    const reset = () => {
        frameRequestRef.current += 1;
        setFrames([]);
        currentFrameRef.current = null;
        setPrediction(null);
        setError("");
    };
    const useFile = (nextFile) => {
        reset();
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = nextFile ? URL.createObjectURL(nextFile) : "";
        setFile(nextFile);
        setUrl("");
        setSource(objectUrlRef.current);
    };
    const handleResult = async (result, sourceUrl) => {
        if (!Array.isArray(result) || !result.length) {
            throw new Error(model.errors.invalidResponse);
        }
        const requestId = frameRequestRef.current;
        let maximum = 0;
        let nextPrediction;
        for (const [index, frame] of result.entries()) {
            const decoded = await decodeDepthVideoFrame(frame);
            if (requestId !== frameRequestRef.current) return;
            maximum = Math.max(maximum, inspectDepthMap(decoded).maximum);
            if (index === 0) nextPrediction = decoded;
        }
        if (maximum <= 0) throw new Error(model.errors.invalidResponse);
        onDepthMaximum(maximum);
        setError("");
        setFrames(result);
        currentFrameRef.current = result[0];
        setPrediction(nextPrediction);
        if (sourceUrl) {
            if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = "";
            setFile(null);
            setUrl(sourceUrl);
            setSource(sourceUrl);
        }
    };
    const updateFrame = () => {
        const video = videoRef.current;
        if (!video || !frames.length || !Number.isFinite(video.duration) || !video.duration) return;
        const index = Math.min(frames.length - 1, Math.max(0, Math.round(video.currentTime / video.duration * (frames.length - 1))));
        void showFrame(frames[index]);
    };

    return (
        <section className="space-y-5">
            <div className="relative rounded-3xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                <FixedSpinner loading={loading} message={model.samples.processing} progress={progress} />
                <SubHeader content={model.mode.video.subheader} className="text-center" />
                <div className="flex flex-col items-center gap-4">
                    <VideoUploader
                        label={model.mode.video.uploadLabel}
                        buttonText={model.mode.video.chooseVideo}
                        ariaLabel={model.mode.video.uploadLabel}
                        endpoint={endpoint}
                        fieldName="source"
                        video={file}
                        onVideoChange={useFile}
                        onResult={handleResult}
                        onError={setError}
                        onPredictionStart={reset}
                        onLoadingChange={setLoading}
                        onProgressChange={setProgress}
                        queryParams={{ output: "depth_map" }}
                        responseParser={readDepthVideoStream}
                        validateFile={(value) => ["video/mp4", "video/webm", "video/ogg"].includes(value.type) ? "" : model.errors.invalidVideo}
                        disabled={loading}
                    />
                    <UrlInput
                        label={model.videoUrlInput.label}
                        placeholder={model.videoUrlInput.placeholder}
                        buttonText={model.videoUrlInput.buttonText}
                        imgUrl={url}
                        setImgUrl={(value) => { reset(); setUrl(value); }}
                        endpoint={endpoint}
                        queryParamName="source"
                        queryParams={{ output: "depth_map" }}
                        responseParser={readDepthVideoStream}
                        inputId={`${model.id}-video-url`}
                        onResult={handleResult}
                        onPredictionStart={reset}
                        onLoadingChange={setLoading}
                        onProgressChange={setProgress}
                        validateUrl={(value) => ["http:", "https:"].includes(value.protocol) ? "" : model.errors.invalidUrl}
                        networkErrorLabel={model.errors.requestUnavailable}
                        mediaType="video"
                        disabled={loading}
                        exampleLabel={model.samples.videoLabel}
                        exampleLoadingLabel={model.samples.videoLoadingLabel}
                        randomClassLabel={model.samples.subject}
                        onExampleClick={async () => {
                            const selection = await getRandomVideoUrl(model, searchTerms);
                            return { ...selection, query: model.samples.subjects[searchTerms.indexOf(selection.query)] };
                        }}
                    />
                </div>
            </div>
            {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
            {source && frames.length ? (
                <DepthController model={model} depthRange={depthRange} onDepthRangeChange={onDepthRangeChange} maxLimit={maxLimit} media={({ showDepth, opacity, isFullscreen }) => (
                    <DepthMeasurement prediction={prediction} labels={model.result} className={`relative mx-auto overflow-hidden bg-black ${isFullscreen ? "h-dvh w-dvw" : "w-full max-w-5xl rounded-xl"}`}>
                        <video ref={videoRef} src={source} controls playsInline onTimeUpdate={updateFrame} className={isFullscreen ? "block h-full w-full object-contain" : "block h-auto max-h-[75vh] w-full"} />
                        {showDepth && depthCanvas ? <DepthOverlay canvas={depthCanvas} label={model.result.depthAlt} opacity={opacity} /> : null}
                    </DepthMeasurement>
                )} />
            ) : null}
        </section>
    );
};
