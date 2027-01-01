import { useEffect, useRef, useState } from "react";
import { PredictionController } from "../../../components/ui/PredictionController.jsx";

export const FaceSwapResult = ({ resultUrl, mediaType, targetFilename, labels }) => {
    const filename = targetFilename || "target";
    const extensionIndex = filename.lastIndexOf(".");
    const basename = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
    const downloadFilename = `${basename}_swap.${mediaType === "video" ? "mp4" : "jpg"}`;
    const containerRef = useRef(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const handleChange = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
        document.addEventListener("fullscreenchange", handleChange);
        return () => document.removeEventListener("fullscreenchange", handleChange);
    }, []);

    const toggleFullscreen = async () => {
        try {
            setError("");
            if (document.fullscreenElement) await document.exitFullscreen();
            else await containerRef.current.requestFullscreen({ navigationUI: "hide" });
        } catch (err) {
            console.error("Unable to change fullscreen mode:", err);
            setError(labels.fullscreenError);
        }
    };

    return (
        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
            <h2 className="mb-5 text-center text-lg font-semibold">{labels.result}</h2>
            <PredictionController
                containerRef={containerRef}
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
                className="lg:grid-cols-[minmax(0,1fr)_22rem]"
                media={mediaType === "video" ? (
                    <video src={resultUrl} controls aria-label={labels.result} className={`${isFullscreen ? "h-full max-h-full" : "max-h-[70vh]"} w-full rounded-xl bg-black object-contain`} />
                ) : (
                    <img src={resultUrl} alt={labels.result} className={`${isFullscreen ? "h-full max-h-full" : "max-h-[70vh]"} w-full rounded-xl bg-black object-contain`} />
                )}
                controlsFooter={(
                    <a href={resultUrl} download={downloadFilename} className="inline-block cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
                        {labels.download}
                    </a>
                )}
            />
            {error ? <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        </section>
    );
};
