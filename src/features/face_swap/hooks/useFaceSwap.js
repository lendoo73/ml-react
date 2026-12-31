import { useEffect, useRef, useState } from "react";
import { API_URL } from "../../../config/settings.js";
import { waitForVideoJob } from "../../../services/videoJobService.js";
import { estimateDuration, readTimingSamples } from "../utils/predictionTiming.js";

const loadTimingSamples = (key) => {
    try {
        const stored = localStorage.getItem(key);
        return stored === null ? [] : readTimingSamples(JSON.parse(stored));
    } catch (error) {
        console.warn("Unable to read face-swap timing history:", error);
        return [];
    }
};

export const useFaceSwap = ({ invalidResponse, networkError, requestFailed }) => {
    const [resultUrl, setResultUrl] = useState("");
    const [job, setJob] = useState(null);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [startedAt, setStartedAt] = useState(null);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [estimatedSeconds, setEstimatedSeconds] = useState(null);
    const controllerRef = useRef(null);

    useEffect(() => () => controllerRef.current?.abort(), []);
    useEffect(() => {
        if (startedAt === null) return;
        const timer = setInterval(() => {
            setElapsedSeconds(Math.floor((performance.now() - startedAt) / 1000));
        }, 1000);
        return () => clearInterval(timer);
    }, [startedAt]);
    useEffect(() => () => {
        if (resultUrl) URL.revokeObjectURL(resultUrl);
    }, [resultUrl]);

    const reset = () => {
        controllerRef.current?.abort();
        controllerRef.current = null;
        setIsLoading(false);
        setProgress(0);
        setStartedAt(null);
        setElapsedSeconds(0);
        setEstimatedSeconds(null);
        setResultUrl("");
        setJob(null);
        setError("");
    };

    const readJson = async (response) => {
        let body;
        try {
            body = await response.json();
        } catch {
            throw new Error(`${requestFailed} (${response.status}): ${invalidResponse}`);
        }
        if (!response.ok) {
            const detail = typeof body?.detail === "string"
                ? body.detail
                : Array.isArray(body?.detail) ? body.detail.map((item) => item.msg).join(", ") : "";
            throw new Error(`${requestFailed} (${response.status})${detail ? `: ${detail}` : ""}`);
        }
        return body;
    };

    const predict = async (source, target, model, { endpoint, targetField, mediaType }) => {
        reset();
        const timingKey = `face-swap-timing:v1:${API_URL}:${model}:${mediaType}`;
        const samples = loadTimingSamples(timingKey);
        const estimate = estimateDuration(samples);
        setEstimatedSeconds(estimate === null ? null : Math.ceil(estimate / 1000));
        const start = performance.now();
        setStartedAt(start);
        setIsLoading(true);
        const controller = new AbortController();
        controllerRef.current = controller;
        const { signal } = controller;
        try {
            const form = new FormData();
            form.append("source", source);
            form.append(targetField, target);
            const query = new URLSearchParams({ model });
            const submission = await readJson(await fetch(`${API_URL}${endpoint}?${query}`, {
                method: "POST",
                body: form,
                signal,
            }));
            if (typeof submission?.job_id !== "string" || !submission.job_id) {
                throw new Error(invalidResponse);
            }
            const jobId = encodeURIComponent(submission.job_id);
            let progress;
            if (mediaType === "video") {
                const result = await waitForVideoJob(`${API_URL}${endpoint}`, submission.job_id, setProgress, signal);
                progress = { job_id: submission.job_id, status: "completed", progress: 100, result };
            } else {
                while (!signal.aborted) {
                    progress = await readJson(await fetch(`${API_URL}${endpoint}/progress/${jobId}`, { signal }));
                    if (progress?.status === "completed") break;
                    if (progress?.status === "failed") throw new Error(progress.error || requestFailed);
                    if (!["pending", "running"].includes(progress?.status)) throw new Error(invalidResponse);
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                }
            }
            if (signal.aborted) return;
            const response = await fetch(`${API_URL}${endpoint}/result/${jobId}`, { signal });
            if (!response.ok) {
                await readJson(response);
            }
            const blob = await response.blob();
            if (!blob.type.startsWith(`${mediaType}/`) || !blob.size) throw new Error(invalidResponse);
            if (signal.aborted) return;
            setResultUrl(URL.createObjectURL(blob));
            setJob({ ...progress, model });
            const duration = performance.now() - start;
            try {
                localStorage.setItem(timingKey, JSON.stringify(
                    readTimingSamples([...loadTimingSamples(timingKey), duration])
                ));
            } catch (error) {
                console.warn("Unable to save face-swap timing history:", error);
            }
        } catch (err) {
            if (!signal.aborted) {
                console.error("Face swap failed:", err);
                setError(err instanceof TypeError ? networkError : err.message || requestFailed);
            }
        } finally {
            if (!signal.aborted) {
                controllerRef.current = null;
                setIsLoading(false);
                setStartedAt(null);
            }
        }
    };

    return { resultUrl, job, error, setError, isLoading, progress, elapsedSeconds, estimatedSeconds, predict, reset };
};
