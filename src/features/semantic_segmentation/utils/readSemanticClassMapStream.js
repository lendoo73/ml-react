import { decodeSemanticPngBytes } from "./decodeSemanticPngBytes.js";

/**
 * Reads the semantic video SSE protocol, retaining one compact PNG byte buffer per frame.
 *
 * @param {Response} response - Response from the semantic `output=class_map` video endpoint.
 * @param {(progress: number) => void} onProgress - Receives per-frame progress updates.
 * @returns {Promise<Array<Object>>} Compact frame records used by the semantic video controller.
 * @example readSemanticClassMapStream(response, setProgress)
 */
export const readSemanticClassMapStream = async (response, onProgress = () => {}) => {
    if (!response.ok) {
        throw new Error(`Semantic video request failed with status ${response.status}.`);
    }
    if (!response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
        throw new Error("Semantic class-map video response is not an event stream.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const frames = [];
    let classNames = null;
    let buffer = "";
    let completed = false;

    const handleEvent = async (eventText) => {
        const data = eventText
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart())
            .join("\n");
        if (!data) return;

        let payload;
        try {
            payload = JSON.parse(data);
        } catch {
            throw new Error("Semantic class-map video stream contains invalid JSON.");
        }

        if (payload.type === "failed") {
            throw new Error(payload.error || "Semantic video prediction failed.");
        }
        if (payload.type === "completed") {
            completed = true;
            onProgress(100);
            return;
        }
        if (payload.type !== "frame") return;

        const { frame_index: frameIndex, width, height, class_ids: classIds, mask_png: maskPng } = payload;
        if (
            !Number.isInteger(frameIndex)
            || !Number.isInteger(width)
            || width < 1
            || !Number.isInteger(height)
            || height < 1
            || !Array.isArray(classIds)
            || typeof maskPng !== "string"
        ) {
            throw new Error("Semantic class-map video frame metadata is invalid.");
        }
        if (payload.class_names) classNames = payload.class_names;
        if (!classNames) throw new Error("Semantic video class-name mapping was not provided.");

        const binary = atob(maskPng);
        const pngBytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        const decoded = await decodeSemanticPngBytes(pngBytes);
        if (decoded.width !== width || decoded.height !== height) {
            throw new Error("Semantic class-map frame dimensions do not match its PNG mask.");
        }
        frames.push({
            frame_index: frameIndex,
            width,
            height,
            class_ids: classIds,
            class_names: classNames,
            mask_ids: decoded.classIds,
            segmentations: classIds.map((id) => ({
                class_name: classNames[id] ?? String(id),
            })),
        });
        if (Number.isFinite(payload.progress)) onProgress(payload.progress);
    };

    while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
            await handleEvent(buffer.slice(0, boundary));
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf("\n\n");
        }
        if (done) break;
    }

    if (buffer.trim()) await handleEvent(buffer);
    if (!completed) throw new Error("Semantic class-map video stream ended before completion.");
    return frames;
};
