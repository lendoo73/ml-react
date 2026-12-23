import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WebcamControlsFooter } from "../../../components/ui/WebcamControlsFooter.jsx";
import { colorizeDepthMap } from "../utils/depthMap.js";
import { DepthController } from "./DepthController.jsx";
import { DepthMeasurement } from "./DepthMeasurement.jsx";
import { DepthOverlay } from "./DepthOverlay.jsx";

export const DepthWebcam = ({ model, endpoint, depthRange, onDepthRangeChange, onDepthMaximum }) => {
    const videoRef = useRef(null);
    const captureRef = useRef(null);
    const streamRef = useRef(null);
    const socketRef = useRef(null);
    const timerRef = useRef(null);
    const pendingRef = useRef(false);
    const generationRef = useRef(0);
    const initializedRef = useRef(false);
    const [running, setRunning] = useState(false);
    const [transitioning, setTransitioning] = useState(false);
    const [prediction, setPrediction] = useState(null);
    const [error, setError] = useState("");
    const depthCanvas = useMemo(() => prediction ? colorizeDepthMap(prediction, depthRange).canvas : null, [prediction, depthRange]);

    const release = useCallback(() => {
        generationRef.current += 1;
        clearInterval(timerRef.current);
        timerRef.current = null;
        const socket = socketRef.current;
        socketRef.current = null;
        if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
        const stream = streamRef.current;
        streamRef.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
        pendingRef.current = false;
    }, []);

    useEffect(() => () => release(), [release]);

    const stop = () => {
        release();
        setRunning(false);
        setTransitioning(false);
        setPrediction(null);
    };
    const start = async () => {
        initializedRef.current = false;
        setError("");
        setTransitioning(true);
        const generation = generationRef.current + 1;
        generationRef.current = generation;
        let stream;
        try {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error(model.errors.cameraUnavailable);
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            if (generationRef.current !== generation) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }
            streamRef.current = stream;
            videoRef.current.srcObject = stream;
            await videoRef.current.play();
            if (generationRef.current !== generation) return;
            const socketUrl = new URL(endpoint);
            socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
            const socket = new WebSocket(socketUrl);
            socketRef.current = socket;
            socket.onmessage = (event) => {
                if (socketRef.current !== socket) return;
                pendingRef.current = false;
                try {
                    const { prediction, maximum } = colorizeDepthMap(JSON.parse(event.data), depthRange);
                    if (!initializedRef.current) {
                        if (maximum <= 0) throw new Error(model.errors.invalidResponse);
                        initializedRef.current = true;
                        onDepthMaximum(maximum, false);
                    }
                    setPrediction(prediction);
                    setError("");
                } catch {
                    setPrediction(null);
                    setError(model.errors.invalidResponse);
                }
            };
            await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error(model.errors.webcamConnection)), 15000);
                const fail = () => {
                    clearTimeout(timeout);
                    reject(new Error(model.errors.webcamConnection));
                };
                socket.onopen = () => {
                    clearTimeout(timeout);
                    resolve();
                };
                socket.onerror = fail;
                socket.onclose = fail;
            });
            if (generationRef.current !== generation) return;
            socket.onclose = () => {
                if (socketRef.current !== socket) return;
                setError(model.errors.webcamConnection);
                stop();
            };
            socket.onerror = () => {
                if (socketRef.current !== socket) return;
                setError(model.errors.webcamConnection);
                stop();
            };
            setRunning(true);
            setTransitioning(false);
            timerRef.current = setInterval(() => {
                const video = videoRef.current;
                const capture = captureRef.current;
                if (pendingRef.current || !video || !capture || video.readyState < 2 || socket.readyState !== WebSocket.OPEN) return;
                capture.width = video.videoWidth;
                capture.height = video.videoHeight;
                const context = capture.getContext("2d");
                if (!context) {
                    setError(model.errors.invalidResponse);
                    return;
                }
                context.drawImage(video, 0, 0);
                pendingRef.current = true;
                capture.toBlob((blob) => {
                    if (socketRef.current !== socket || socket.readyState !== WebSocket.OPEN) {
                        pendingRef.current = false;
                        return;
                    }
                    if (!blob) {
                        pendingRef.current = false;
                        setError(model.errors.invalidResponse);
                        return;
                    }
                    socket.send(blob);
                }, "image/jpeg", 0.75);
            }, 250);
        } catch (startError) {
            if (generationRef.current !== generation) return;
            release();
            setError(startError.message || model.errors.webcamConnection);
            setRunning(false);
            setTransitioning(false);
        }
    };

    return (
        <DepthController
            model={model}
            depthRange={depthRange}
            onDepthRangeChange={onDepthRangeChange}
            media={({ showDepth, opacity, isFullscreen }) => (
                <DepthMeasurement prediction={prediction} labels={model.result} className={`relative mx-auto overflow-hidden bg-black ${isFullscreen ? "h-dvh w-dvw" : "w-full max-w-5xl rounded-xl"}`}>
                    <video ref={videoRef} autoPlay muted playsInline className={isFullscreen ? "block h-full w-full object-contain" : "block h-auto max-h-[75vh] w-full"} />
                    {showDepth && depthCanvas ? <DepthOverlay canvas={depthCanvas} label={model.result.depthAlt} opacity={opacity} /> : null}
                    <canvas ref={captureRef} className="hidden" />
                </DepthMeasurement>
            )}
            controlsFooter={(
                <WebcamControlsFooter
                    isRunning={running}
                    isTransitioning={transitioning}
                    onClick={running ? stop : start}
                    startLabel={model.webcamLabels.start}
                    stopLabel={model.webcamLabels.stop}
                    startingLabel={model.webcamLabels.starting}
                    error={error}
                />
            )}
        />
    );
};
