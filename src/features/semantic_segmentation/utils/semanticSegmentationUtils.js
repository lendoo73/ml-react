import { getContrastColor } from "../../../utils/getAnnotationColor.js";

const IGNORE_CLASS_ID = 255;

const getClassColor = (classId) => {
    const hue = (classId * 137.508) % 360;
    const chroma = 0.72;
    const secondary = chroma * (1 - Math.abs((hue / 60) % 2 - 1));
    const offset = 0.14;
    let red = 0;
    let green = 0;
    let blue = 0;

    if (hue < 60) [red, green] = [chroma, secondary];
    else if (hue < 120) [red, green] = [secondary, chroma];
    else if (hue < 180) [green, blue] = [chroma, secondary];
    else if (hue < 240) [green, blue] = [secondary, chroma];
    else if (hue < 300) [red, blue] = [secondary, chroma];
    else [red, blue] = [chroma, secondary];

    return [
        Math.round((red + offset) * 255),
        Math.round((green + offset) * 255),
        Math.round((blue + offset) * 255),
    ];
};

export const normalizeSemanticPrediction = (response) => {
    if (Array.isArray(response)) return response[0] ?? null;
    return response && typeof response === "object" ? response : null;
};

/**
 * Converts a semantic class map to RGBA pixels, optionally hiding unselected class IDs.
 *
 * @param {number[][]} classMap - Row-major semantic class IDs.
 * @param {Set<number>|null} visibleClassIds - IDs to render, or null to render all classes.
 * @returns {{ width: number, height: number, pixels: Uint8ClampedArray }} Canvas pixel data.
 * @example colorizeSemanticClassMap([[0, 1]], new Set([1]))
 */
export const colorizeSemanticClassMap = (classMap, visibleClassIds = null) => {
    if (!Array.isArray(classMap) || classMap.length === 0 || !Array.isArray(classMap[0])) {
        throw new Error("Semantic prediction did not include a valid class map.");
    }

    const width = classMap[0].length;
    const height = classMap.length;
    if (!width || classMap.some((row) => !Array.isArray(row) || row.length !== width)) {
        throw new Error("Semantic class map rows must have equal, non-zero width.");
    }

    const pixels = new Uint8ClampedArray(width * height * 4);
    classMap.forEach((row, y) => row.forEach((rawClassId, x) => {
        const classId = Number(rawClassId);
        if (!Number.isInteger(classId)) {
            throw new Error("Semantic class map values must be integers.");
        }

        const offset = (y * width + x) * 4;
        if (
            classId < 0
            || classId === IGNORE_CLASS_ID
            || (visibleClassIds && !visibleClassIds.has(classId))
        ) return;

        const [red, green, blue] = getClassColor(classId);
        pixels[offset] = red;
        pixels[offset + 1] = green;
        pixels[offset + 2] = blue;
        pixels[offset + 3] = 255;
    }));

    return { width, height, pixels };
};

export const colorizeSemanticClassIds = (classIds, width, height, visibleClassIds = null) => {
    if (
        !(classIds instanceof Uint8Array)
        || !Number.isInteger(width)
        || !Number.isInteger(height)
        || width < 1
        || height < 1
        || classIds.length !== width * height
    ) {
        throw new Error("Semantic class IDs do not match the declared map dimensions.");
    }

    const pixels = new Uint8ClampedArray(classIds.length * 4);
    classIds.forEach((classId, index) => {
        if (
            classId === IGNORE_CLASS_ID
            || (visibleClassIds && !visibleClassIds.has(classId))
        ) return;
        const [red, green, blue] = getClassColor(classId);
        const offset = index * 4;
        pixels[offset] = red;
        pixels[offset + 1] = green;
        pixels[offset + 2] = blue;
        pixels[offset + 3] = 255;
    });

    return { width, height, pixels };
};

/**
 * Creates a drawable transparent canvas for a semantic prediction.
 *
 * @param {{ class_map?: number[][] }} prediction - Semantic prediction containing a class map.
 * @param {Set<number>|null} visibleClassIds - IDs to render, or null to render all classes.
 * @returns {HTMLCanvasElement} The colorized semantic mask canvas.
 * @example createSemanticMaskCanvas(prediction, new Set([0, 2]))
 */
export const createSemanticMaskCanvas = (prediction, visibleClassIds = null) => {
    const { width, height, pixels } = colorizeSemanticClassMap(prediction?.class_map, visibleClassIds);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to create the semantic mask canvas.");

    const imageData = context.createImageData(width, height);
    imageData.data.set(pixels);
    context.putImageData(imageData, 0, 0);
    return canvas;
};

export const createSemanticMaskCanvasFromClassIds = (classIds, width, height, visibleClassIds = null) => {
    const { pixels } = colorizeSemanticClassIds(classIds, width, height, visibleClassIds);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to create the semantic mask canvas.");

    const imageData = context.createImageData(width, height);
    imageData.data.set(pixels);
    context.putImageData(imageData, 0, 0);
    return canvas;
};

export const getSemanticClassEntries = (prediction, fallbackClasses = []) => {
    if (!Array.isArray(prediction?.class_map)) return [];
    const classIds = new Set();
    prediction.class_map.forEach((row) => row.forEach((classId) => {
        const id = Number(classId);
        if (Number.isInteger(id) && id >= 0 && id !== IGNORE_CLASS_ID) {
            classIds.add(id);
        }
    }));

    return [...classIds]
        .sort((firstId, secondId) => firstId - secondId)
        .map((id) => ({
            id,
            name: prediction.class_names?.[id] ?? fallbackClasses[id] ?? String(id),
            color: getClassColor(id),
        }));
};

export const getSemanticClassEntriesFromIds = (classIds, classNames = {}, fallbackClasses = []) => (
    [...new Set(classIds)]
        .filter((id) => Number.isInteger(id) && id >= 0 && id !== IGNORE_CLASS_ID)
        .sort((firstId, secondId) => firstId - secondId)
        .map((id) => ({
            id,
            name: classNames[id] ?? fallbackClasses[id] ?? String(id),
            color: getClassColor(id),
        }))
);

/**
 * Builds selector colors from the same class IDs used to color video masks.
 *
 * @param {Array<Object>|null} frames - Semantic video frames.
 * @returns {Map<string, Object>} Class names mapped to selector colors.
 * @example getSemanticVideoClassColors([{ class_ids: [15], class_names: { 15: "bus" } }])
 */
export const getSemanticVideoClassColors = (frames) => {
    const colors = new Map();
    for (const frame of frames ?? []) {
        for (const entry of getSemanticClassEntriesFromIds(frame.class_ids, frame.class_names)) {
            if (colors.has(entry.name)) continue;
            const badge = entry.color.map((channel) => Math.round(channel * 0.6));
            colors.set(entry.name, {
                color: `rgb(${entry.color.join(",")})`,
                textColor: getContrastColor(entry.color),
                badgeColor: `rgb(${badge.join(",")})`,
                badgeTextColor: getContrastColor(badge),
            });
        }
    }
    return colors;
};

const normalizeClassName = (className) => String(className ?? "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .trim();

export const semanticPredictionContainsClass = (prediction, selectedClass, fallbackClasses = []) => {
    const normalizedSelectedClass = normalizeClassName(selectedClass);
    if (!normalizedSelectedClass) return false;

    return getSemanticClassEntries(prediction, fallbackClasses).some(({ name }) => (
        normalizeClassName(name) === normalizedSelectedClass
    ));
};
