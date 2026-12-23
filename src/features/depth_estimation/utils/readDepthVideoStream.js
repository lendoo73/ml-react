/**
 * Read compact per-frame depth maps from the depth video event stream.
 *
 * @param {Response} response - Successful depth-map video response.
 * @param {{onProgress?: (progress: number) => void}} options - Progress callback.
 * @returns {Promise<Array<object>>} Ordered frames with compressed depth values.
 * @example await readDepthVideoStream(response, { onProgress: updateProgress })
 */
export const readDepthVideoStream = async (response, { onProgress = () => {} } = {}) => {
    if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
        throw new Error("Depth video response is not a valid event stream.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const frames = [];
    let buffer = "";
    let completed = false;
    const handleEvent = (event) => {
        const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart()).join("\n");
        if (!data) return;
        let payload;
        try {
            payload = JSON.parse(data);
        } catch {
            throw new Error("Depth video stream contains invalid JSON.");
        }
        if (completed) throw new Error("Depth video stream contains events after completion.");
        if (payload.type === "failed") throw new Error(payload.error || "Depth video prediction failed.");
        if (payload.type === "completed") {
            if (!frames.length || payload.frame_count !== frames.length) {
                throw new Error("Depth video stream has an invalid frame count.");
            }
            completed = true;
            onProgress(100);
            return;
        }
        if (payload.type !== "frame") return;
        if (payload.frame_index !== frames.length
            || !Number.isSafeInteger(payload.width) || payload.width < 1
            || !Number.isSafeInteger(payload.height) || payload.height < 1
            || typeof payload.depth_deflate !== "string" || !payload.depth_deflate) {
            throw new Error("Depth video frame metadata is invalid.");
        }
        let compressed;
        try {
            compressed = Uint8Array.from(atob(payload.depth_deflate), (character) => character.charCodeAt(0));
        } catch {
            throw new Error("Depth video frame data is invalid.");
        }
        frames.push({ frameIndex: payload.frame_index, width: payload.width, height: payload.height, compressed });
        if (Number.isFinite(payload.progress)) onProgress(payload.progress);
    };

    try {
        while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });
            let boundary = buffer.search(/\r?\n\r?\n/);
            while (boundary >= 0) {
                const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)[0];
                handleEvent(buffer.slice(0, boundary));
                buffer = buffer.slice(boundary + separator.length);
                boundary = buffer.search(/\r?\n\r?\n/);
            }
            if (done) break;
        }
        if (buffer.trim()) handleEvent(buffer);
        if (!completed) throw new Error("Depth video stream ended before completion.");
        return frames;
    } catch (error) {
        await reader.cancel();
        throw error;
    } finally {
        reader.releaseLock();
    }
};

/**
 * Decode one compressed frame without retaining expanded maps for the entire video.
 *
 * @param {object} frame - A frame returned by readDepthVideoStream.
 * @returns {Promise<object>} Depth map with row-major float values.
 * @example await decodeDepthVideoFrame(frames[0])
 */
export const decodeDepthVideoFrame = async (frame) => {
    const stream = new Blob([frame.compressed]).stream().pipeThrough(new DecompressionStream("deflate"));
    const bytes = await new Response(stream).arrayBuffer();
    if (bytes.byteLength !== frame.width * frame.height * 4) {
        throw new Error("Depth video frame dimensions do not match its data.");
    }
    const view = new DataView(bytes);
    const values = new Float32Array(frame.width * frame.height);
    for (let index = 0; index < values.length; index += 1) {
        values[index] = view.getFloat32(index * 4, true);
    }
    return { width: frame.width, height: frame.height, depth_map: values, unit: "m" };
};
