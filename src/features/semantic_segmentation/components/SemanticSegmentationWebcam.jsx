import { useCallback, useEffect, useRef, useState } from "react";
import { PredictionController } from "../../../components/ui/PredictionController.jsx";
import { Checkbox } from "../../../components/ui/Checkbox.jsx";
import { WebcamControlsFooter } from "../../../components/ui/WebcamControlsFooter.jsx";
import { API_URL } from "../../../config/settings.js";
import {
    createSemanticMaskCanvas,
    createSemanticMaskCanvasFromClassIds,
    getSemanticClassEntries,
    getSemanticClassEntriesFromIds,
    normalizeSemanticPrediction,
} from "../utils/semanticSegmentationUtils.js";
import { decodeSemanticPngBytes } from "../utils/decodeSemanticPngBytes.js";
import { mergeSemanticClassEntries } from "../utils/mergeSemanticClassEntries.js";

const FRAME_INTERVAL_MS = 250;

const getWebSocketUrl = (modelId, output) => {
    const url = new URL(`${API_URL}/api/semantic_segmentation/predict/webcam`);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("model", modelId);
    url.searchParams.set("output", output);
    return url;
};

export const SemanticSegmentationWebcam = ({ model, dataset, output = "json" }) => {
    const containerRef = useRef(null);
    const videoRef = useRef(null);
    const overlayRef = useRef(null);
    const captureRef = useRef(null);
    const socketRef = useRef(null);
    const streamRef = useRef(null);
    const timerRef = useRef(null);
    const inferencePendingRef = useRef(false);
    const pendingMetadataRef = useRef(null);
    const currentPredictionRef = useRef(null);
    const visibleClassIdsRef = useRef(new Set());
    const showAllClassesRef = useRef(true);
    const [maskCanvas, setMaskCanvas] = useState(null);
    const [classEntries, setClassEntries] = useState([]);
    const [visibleClassIds, setVisibleClassIds] = useState(() => new Set());
    const [showMask, setShowMask] = useState(true);
    const [isRunning, setIsRunning] = useState(false);
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [error, setError] = useState("");

    const releaseWebcam = useCallback(() => {
        clearInterval(timerRef.current);
        timerRef.current = null;
        const socket = socketRef.current;
        socketRef.current = null;
        if (socket && socket.readyState < WebSocket.CLOSING) socket.close();

        const stream = streamRef.current;
        streamRef.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
        inferencePendingRef.current = false;
        pendingMetadataRef.current = null;
    }, []);

    const stopWebcam = useCallback(() => {
        releaseWebcam();
        setMaskCanvas(null);
        setClassEntries([]);
        setVisibleClassIds(new Set());
        currentPredictionRef.current = null;
        visibleClassIdsRef.current = new Set();
        showAllClassesRef.current = true;
        setIsRunning(false);
        setIsTransitioning(false);
    }, [releaseWebcam]);

    const updateMask = useCallback((nextVisibleClassIds) => {
        const current = currentPredictionRef.current;
        if (!current) return;
        setMaskCanvas(current.type === "class-ids"
            ? createSemanticMaskCanvasFromClassIds(
                current.classIds,
                current.width,
                current.height,
                nextVisibleClassIds,
            )
            : createSemanticMaskCanvas(current.prediction, nextVisibleClassIds));
    }, []);

    const updateClassEntries = useCallback((entries) => {
        setClassEntries((currentEntries) => mergeSemanticClassEntries(currentEntries, entries));
        let nextVisible = visibleClassIdsRef.current;
        if (showAllClassesRef.current) {
            const expandedVisible = new Set(nextVisible);
            entries.forEach(({ id }) => expandedVisible.add(id));
            if (expandedVisible.size > nextVisible.size) {
                nextVisible = expandedVisible;
                visibleClassIdsRef.current = nextVisible;
                setVisibleClassIds(nextVisible);
            }
        }
        updateMask(nextVisible);
    }, [updateMask]);

    useEffect(() => () => releaseWebcam(), [releaseWebcam]);

    useEffect(() => {
        const onFullscreenChange = () => {
            setIsFullscreen(document.fullscreenElement === containerRef.current);
        };
        document.addEventListener("fullscreenchange", onFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
    }, []);

    useEffect(() => {
        const video = videoRef.current;
        const canvas = overlayRef.current;
        if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (showMask && maskCanvas) {
            context.globalAlpha = 0.55;
            context.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);
            context.globalAlpha = 1;
        }
    }, [maskCanvas, showMask, isRunning]);

    const startWebcam = async () => {
        setError("");
        setMaskCanvas(null);
        setClassEntries([]);
        setVisibleClassIds(new Set());
        currentPredictionRef.current = null;
        visibleClassIdsRef.current = new Set();
        showAllClassesRef.current = true;
        setIsTransitioning(true);
        let stream;
        let socket;

        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error(model.errors.cameraUnavailable);
            }
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            streamRef.current = stream;
            videoRef.current.srcObject = stream;
            await videoRef.current.play();

            socket = new WebSocket(getWebSocketUrl(model.apiModel, output));
            socketRef.current = socket;
            socket.binaryType = "arraybuffer";
            socket.onmessage = async (event) => {
                if (socketRef.current !== socket) return;
                let expectsBinaryMap = false;
                try {
                    if (typeof event.data === "string") {
                        const message = JSON.parse(event.data);
                        if (message?.type === "class_map") {
                            pendingMetadataRef.current = message;
                            expectsBinaryMap = true;
                            return;
                        }

                        inferencePendingRef.current = false;
                        const nextPrediction = normalizeSemanticPrediction(message);
                        if (!nextPrediction?.class_map || !nextPrediction?.class_names) {
                            throw new Error(model.errors.invalidResponse);
                        }
                        const entries = getSemanticClassEntries(nextPrediction, dataset?.classes);
                        currentPredictionRef.current = { type: "matrix", prediction: nextPrediction };
                        updateClassEntries(entries);
                        setError("");
                        return;
                    }

                    const metadata = pendingMetadataRef.current;
                    pendingMetadataRef.current = null;
                    if (!metadata || metadata.type !== "class_map") {
                        throw new Error(model.errors.invalidResponse);
                    }
                    const decoded = await decodeSemanticPngBytes(new Uint8Array(event.data));
                    if (decoded.width !== metadata.width || decoded.height !== metadata.height) {
                        throw new Error(model.errors.invalidResponse);
                    }
                    const entries = getSemanticClassEntriesFromIds(
                        [...new Set(decoded.classIds)],
                        metadata.class_names,
                        dataset?.classes,
                    );
                    currentPredictionRef.current = {
                        type: "class-ids",
                        classIds: decoded.classIds,
                        width: decoded.width,
                        height: decoded.height,
                    };
                    updateClassEntries(entries);
                    setError("");
                } catch (messageError) {
                    setError(messageError.message || model.errors.invalidResponse);
                } finally {
                    if (!expectsBinaryMap && socketRef.current === socket) {
                        inferencePendingRef.current = false;
                    }
                }
            };
            socket.onclose = () => {
                if (socketRef.current !== socket) return;
                inferencePendingRef.current = false;
                setError(model.errors.webcamConnection);
                stopWebcam();
            };

            await new Promise((resolve, reject) => {
                socket.onopen = resolve;
                socket.onerror = () => reject(new Error(model.errors.webcamConnection));
            });

            socket.onerror = () => {
                if (socketRef.current !== socket) return;
                setError(model.errors.webcamConnection);
                stopWebcam();
            };
            setIsRunning(true);
            setIsTransitioning(false);
            timerRef.current = setInterval(() => {
                const video = videoRef.current;
                const capture = captureRef.current;
                if (
                    inferencePendingRef.current
                    || !video
                    || !capture
                    || video.readyState < 2
                    || socket.readyState !== WebSocket.OPEN
                ) return;

                inferencePendingRef.current = true;
                capture.width = video.videoWidth;
                capture.height = video.videoHeight;
                capture.getContext("2d")?.drawImage(video, 0, 0);
                capture.toBlob((blob) => {
                    if (!blob || socket.readyState !== WebSocket.OPEN) {
                        inferencePendingRef.current = false;
                        return;
                    }
                    socket.send(blob);
                }, "image/jpeg", 0.75);
            }, FRAME_INTERVAL_MS);
        } catch (startError) {
            socket?.close();
            stream?.getTracks().forEach((track) => track.stop());
            if (socketRef.current === socket) socketRef.current = null;
            if (streamRef.current === stream) streamRef.current = null;
            if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
            setError(startError.message || model.errors.webcamConnection);
            setIsRunning(false);
            setIsTransitioning(false);
        }
    };

    const setVisibleClasses = (ids, showAll = false) => {
        const nextVisible = new Set(ids);
        showAllClassesRef.current = showAll;
        visibleClassIdsRef.current = nextVisible;
        setVisibleClassIds(nextVisible);
        updateMask(nextVisible);
    };

    const handleClassVisibilityChange = (classId, checked) => {
        const nextVisible = new Set(visibleClassIdsRef.current);
        if (checked) nextVisible.add(classId);
        else nextVisible.delete(classId);
        setVisibleClasses(nextVisible);
    };

    const toggleFullscreen = async () => {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await containerRef.current?.requestFullscreen();
    };

    return (
        <div className="space-y-5">
            <PredictionController
                containerRef={containerRef}
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
                className="grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem]"
                media={(
                    <div className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-xl bg-black">
                        <video
                            ref={videoRef}
                            autoPlay
                            muted
                            playsInline
                            className="block h-auto max-h-[75vh] w-full object-contain"
                        />
                        <canvas
                            ref={overlayRef}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full"
                        />
                        <canvas ref={captureRef} className="hidden" />
                    </div>
                )}
                modelSections={[
                    {
                        id: "semantic-classes",
                        title: model.imageResult.semanticClasses,
                        content: classEntries.length > 0 ? (
                            <div className="space-y-3">
                                <div className="flex justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setVisibleClasses(classEntries.map(({ id }) => id), true)}
                                        className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
                                    >
                                        {model.classMapLabels.selectAll}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setVisibleClasses([])}
                                        className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
                                    >
                                        {model.classMapLabels.clearAll}
                                    </button>
                                </div>
                                <ul className="max-h-64 space-y-2 overflow-y-auto">
                                    {classEntries.map((entry) => (
                                        <li key={entry.id}>
                                            <Checkbox
                                                checked={visibleClassIds.has(entry.id)}
                                                onChange={(event) => handleClassVisibilityChange(
                                                    entry.id,
                                                    event.target.checked,
                                                )}
                                                className={`min-w-0 rounded-lg px-2 py-1.5 ${visibleClassIds.has(entry.id) ? "" : "opacity-50"}`}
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
                            </div>
                        ) : <p className="text-sm text-gray-500 dark:text-gray-400">{model.classMapLabels.noClasses}</p>,
                    },
                ]}
                annotationOptions={[{
                    id: "semantic-mask",
                    label: model.imageResult.showOverlay,
                    checked: showMask,
                    onChange: setShowMask,
                }]}
                controlsFooter={(
                    <WebcamControlsFooter
                        isRunning={isRunning}
                        isTransitioning={isTransitioning}
                        onClick={isRunning ? stopWebcam : startWebcam}
                        startLabel={model.webcamLabels.start}
                        stopLabel={model.webcamLabels.stop}
                        startingLabel={model.webcamLabels.starting}
                        error={error}
                    />
                )}
            />
        </div>
    );
};
