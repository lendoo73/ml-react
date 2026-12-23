/**
 * Validate a prediction and find its highest depth.
 * @param {object|object[]} response - API prediction.
 * @returns {{prediction: object, rows: Array, maximum: number}} Validated values.
 * @example inspectDepthMap({ width: 1, height: 1, depth_map: [[2]] })
 */
export const inspectDepthMap = (response) => {
    const prediction = Array.isArray(response) ? response[0] : response;
    const { width, height, depth_map: map } = prediction ?? {};
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
        || (!(map instanceof Float32Array) && !Array.isArray(map))
        || map.length !== (map instanceof Float32Array ? width * height : height)) {
        throw new Error("Invalid depth map dimensions.");
    }
    const rows = map instanceof Float32Array
        ? Array.from({ length: height }, (_, y) => map.subarray(y * width, (y + 1) * width))
        : map;
    let maximum = -Infinity;
    for (const row of rows) {
        if (!(row instanceof Float32Array) && !Array.isArray(row)) throw new Error("Invalid depth map row.");
        if (row.length !== width) throw new Error("Invalid depth map row.");
        for (const value of row) {
            if (!Number.isFinite(value)) throw new Error("Invalid depth value.");
            maximum = Math.max(maximum, value);
        }
    }
    return { prediction, rows, maximum };
};

/**
 * Map a pointer position onto a centered, contained depth map.
 * @param {{left: number, top: number, width: number, height: number}} bounds - Display bounds.
 * @param {number} width - Depth map width.
 * @param {number} height - Depth map height.
 * @param {number} clientX - Pointer horizontal position.
 * @param {number} clientY - Pointer vertical position.
 * @returns {{x: number, y: number}|null} Normalized position, or null outside the map.
 * @example depthPositionFromPointer({ left: 0, top: 0, width: 100, height: 100 }, 100, 100, 50, 50)
 */
export const depthPositionFromPointer = (bounds, width, height, clientX, clientY) => {
    if (bounds.width <= 0 || bounds.height <= 0 || width <= 0 || height <= 0) return null;
    const scale = Math.min(bounds.width / width, bounds.height / height);
    const renderedWidth = width * scale;
    const renderedHeight = height * scale;
    const x = (clientX - bounds.left - (bounds.width - renderedWidth) / 2) / renderedWidth;
    const y = (clientY - bounds.top - (bounds.height - renderedHeight) / 2) / renderedHeight;
    return x >= 0 && x < 1 && y >= 0 && y < 1 ? { x, y } : null;
};

/**
 * Read a validated depth prediction at a normalized position.
 * @param {object} prediction - Validated depth map prediction.
 * @param {{x: number, y: number}} position - Normalized position within the map.
 * @returns {number} Predicted distance in meters.
 * @example depthAtPosition({ width: 1, height: 1, depth_map: [[2]] }, { x: 0.5, y: 0.5 })
 */
export const depthAtPosition = (prediction, position) => {
    const x = Math.min(prediction.width - 1, Math.max(0, Math.floor(position.x * prediction.width)));
    const y = Math.min(prediction.height - 1, Math.max(0, Math.floor(position.y * prediction.height)));
    const map = prediction.depth_map;
    return map instanceof Float32Array ? map[y * prediction.width + x] : map[y][x];
};

/**
 * Colorize depths against a fixed distance range in meters.
 * @param {object|object[]} response - API depth prediction or one-element response.
 * @param {{max: number, stops: number[]}} range - Maximum distance and relative color stops.
 * @returns {{prediction: object, canvas: HTMLCanvasElement, maximum: number}} Colorized prediction.
 * @example colorizeDepthMap({ width: 1, height: 1, depth_map: [[2]] }, { max: 10, stops: [0.25, 0.5, 0.75] })
 */
export const colorizeDepthMap = (response, range) => {
    if (!range || !Number.isFinite(range.max) || range.max <= 0
        || !Array.isArray(range.stops) || range.stops.length !== 3
        || !range.stops.every(Number.isFinite)
        || range.stops[0] <= 0 || range.stops[0] >= range.stops[1]
        || range.stops[1] >= range.stops[2] || range.stops[2] >= 1) {
        throw new Error("Invalid depth color range.");
    }
    const { prediction, rows, maximum } = inspectDepthMap(response);
    const { width, height } = prediction;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");
    const pixels = context.createImageData(width, height);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const value = Math.max(0, Math.min(1, rows[y][x] / range.max));
            const offset = (y * width + x) * 4;
            const [yellow, green, blue] = range.stops;
            if (value <= yellow) {
                pixels.data[offset] = 255;
                pixels.data[offset + 1] = Math.round(255 * value / yellow);
            } else if (value <= green) {
                pixels.data[offset] = Math.round(255 * (green - value) / (green - yellow));
                pixels.data[offset + 1] = 255;
            } else if (value <= blue) {
                pixels.data[offset + 1] = Math.round(255 * (blue - value) / (blue - green));
                pixels.data[offset + 2] = Math.round(255 * (value - green) / (blue - green));
            } else {
                pixels.data[offset] = Math.round(128 * (value - blue) / (1 - blue));
                pixels.data[offset + 2] = 255;
            }
            pixels.data[offset + 3] = 255;
        }
    }
    context.putImageData(pixels, 0, 0);
    return { prediction, canvas, maximum };
};
