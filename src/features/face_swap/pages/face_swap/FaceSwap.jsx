import { useState } from "react";
import { FileUploader } from "../../../../components/ui/FileUploader.jsx";
import { VideoUploader } from "../../../../components/ui/VideoUploader.jsx";
import { FixedSpinner } from "../../../../components/ui/FixedSpinner.jsx";
import { ClassificationPageLayout } from "../../../classification/components/sections/ClassificationPageLayout.jsx";
import { Hero } from "../../../classification/components/sections/Hero.jsx";
import { SourceCards } from "../../../classification/components/sections/SourceCards.jsx";
import { FaceSwapResult } from "../../components/FaceSwapResult.jsx";
import { useFaceSwap } from "../../hooks/useFaceSwap.js";

const INPUTS = {
    image: { endpoint: "/api/face_swap/predict/image", targetField: "target", mediaType: "image" },
    video: { endpoint: "/api/face_swap/predict/video", targetField: "target_video", mediaType: "video" },
};
const VIDEO_MODELS = [
    { id: "facefusion-3.9.2-local", label: "faceFusion" },
    { id: "minimax-h3-gguf-q4-k-m-local", label: "minimaxH3" },
];
const MODELS = [
    { id: "qwen-image-2.1-gguf-q3-k-xl-local", label: "qwenGguf" },
    { id: "qwen-image-2.1-huggingface-space", label: "qwenSpace" },
    { id: "qwen-image-edit-2509-gguf-q4-k-m-local", label: "qwenEdit" },
    { id: "facefusion-3.9.2-local", label: "faceFusion" },
];

export const FaceSwap = ({ model }) => {
    const [source, setSource] = useState(null);
    const [target, setTarget] = useState(null);
    const [activeSourceId, setActiveSourceId] = useState("image");
    const [selectedModel, setSelectedModel] = useState(MODELS[0].id);
    const [selectedVideoModel, setSelectedVideoModel] = useState(VIDEO_MODELS[0].id);
    const { resultUrl, error, setError, isLoading, progress, elapsedSeconds, estimatedSeconds, predict, reset } = useFaceSwap({
        invalidResponse: model.form.invalidResponse,
        networkError: model.form.networkError,
        requestFailed: model.form.requestFailed,
    });

    const validateImage = (file) => (
        file.size > 0 && ["image/jpeg", "image/png", "image/webp"].includes(file.type)
            ? ""
            : model.form.invalidFile
    );
    const validateVideo = (file) => (
        file.size > 0 && ["video/mp4", "video/webm", "video/ogg"].includes(file.type)
            ? ""
            : model.form.invalidVideo
    );
    const changeSource = (id) => {
        if (id === activeSourceId) return;
        reset();
        setTarget(null);
        setActiveSourceId(id);
    };
    const handleSubmit = (event) => {
        event.preventDefault();
        if (!source || !target) {
            setError(activeSourceId === "video" ? model.form.missingVideoFiles : model.form.missingFiles);
            return;
        }
        void predict(source, target, activeSourceId === "video" ? selectedVideoModel : selectedModel, INPUTS[activeSourceId]);
    };

    return (
        <ClassificationPageLayout>
            <Hero
                {...model.hero}
                images={[
                    { src: "/images/face-swap-source.jpg", alt: model.hero.source, label: model.hero.source },
                    { src: "/images/face-swap-target.jpg", alt: model.hero.target, label: model.hero.target },
                    { src: "/images/face-swap-result.jpg", alt: model.hero.result, label: model.hero.result },
                ]}
            />
            <SourceCards
                sources={Object.keys(INPUTS).map((id) => ({ id, ...model.mode[id] }))}
                selectedSourceId={activeSourceId}
                onSelect={changeSource}
            />
            <form onSubmit={handleSubmit} className="relative overflow-hidden rounded-3xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                <FixedSpinner
                    loading={isLoading}
                    message={activeSourceId === "video" ? model.form.processingVideo : model.form.processing}
                    progress={activeSourceId === "video" ? progress : undefined}
                >
                    <div className="mt-3 max-w-64 space-y-2 text-sm text-slate-200">
                        <p>{model.form.elapsed.replace("{seconds}", String(elapsedSeconds))}</p>
                        {estimatedSeconds === null ? (
                            <p>{model.form.noEstimate}</p>
                        ) : elapsedSeconds >= estimatedSeconds ? (
                            <p>{model.form.longerThanEstimate}</p>
                        ) : (
                            <p>{model.form.estimatedRemaining.replace("{seconds}", String(estimatedSeconds - elapsedSeconds))}</p>
                        )}
                        <p className="text-xs text-slate-400">{model.form.estimateDisclaimer}</p>
                    </div>
                </FixedSpinner>
                <h2 className="mb-5 text-center text-lg font-semibold">{model.form.title}</h2>
                <div className="flex flex-col items-center gap-5">
                    <label className="flex w-full max-w-md flex-col gap-2 text-sm font-medium" htmlFor="face-swap-model">
                        {activeSourceId === "video" ? model.form.videoModel : model.form.model}
                        <select
                            id="face-swap-model"
                            value={activeSourceId === "video" ? selectedVideoModel : selectedModel}
                            disabled={isLoading}
                            onChange={(event) => {
                                if (activeSourceId === "video") setSelectedVideoModel(event.target.value);
                                else setSelectedModel(event.target.value);
                                reset();
                            }}
                            className="w-full min-w-0 cursor-pointer rounded-lg border border-gray-300 bg-white p-2 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                        >
                            {(activeSourceId === "video" ? VIDEO_MODELS : MODELS)
                                .map((item) => <option key={item.id} value={item.id}>{model.form.models[item.label]}</option>)}
                        </select>
                    </label>
                    {activeSourceId === "video" && selectedVideoModel === "minimax-h3-gguf-q4-k-m-local" ? (
                        <p className="max-w-md text-sm text-amber-700 dark:text-amber-300">{model.form.h3Warning}</p>
                    ) : null}
                    {activeSourceId === "image" && selectedModel === "qwen-image-2.1-huggingface-space" ? (
                        <p className="max-w-md text-sm text-amber-700 dark:text-amber-300">{model.form.remoteWarning}</p>
                    ) : null}
                    <FileUploader
                        label={model.form.source}
                        buttonText={model.form.choose}
                        accept="image/jpeg,image/png,image/webp"
                        file={source}
                        disabled={isLoading}
                        validateFile={validateImage}
                        onError={(message) => {
                            if (message) { setSource(null); reset(); }
                            setError(message);
                        }}
                        onFileSelect={(file) => { setSource(file); reset(); }}
                    />
                    {activeSourceId === "image" ? (
                        <FileUploader
                            label={model.form.target}
                            buttonText={model.form.choose}
                            accept="image/jpeg,image/png,image/webp"
                            file={target}
                            disabled={isLoading}
                            validateFile={validateImage}
                            onError={(message) => {
                                if (message) { setTarget(null); reset(); }
                                setError(message);
                            }}
                            onFileSelect={(file) => { setTarget(file); reset(); }}
                        />
                    ) : (
                        <VideoUploader
                            label={model.form.targetVideo}
                            ariaLabel={model.form.targetVideo}
                            buttonText={model.form.chooseVideo}
                            video={target}
                            disabled={isLoading}
                            validateFile={validateVideo}
                            onError={(message) => { reset(); setError(message); }}
                            onVideoChange={(file) => { setTarget(file); reset(); }}
                        />
                    )}
                    <button type="submit" disabled={isLoading} className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60">
                        {isLoading ? (activeSourceId === "video" ? model.form.processingVideo : model.form.processing) : model.form.submit}
                    </button>
                    {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
                </div>
            </form>
            {resultUrl ? <FaceSwapResult resultUrl={resultUrl} mediaType={activeSourceId} targetFilename={target?.name} labels={model.form} /> : null}
        </ClassificationPageLayout>
    );
};
