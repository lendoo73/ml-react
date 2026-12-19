import { decodeSemanticPngBytes } from "./decodeSemanticPngBytes.js";

/**
 * Reads a class-map PNG response and restores its metadata headers and row-major matrix.
 *
 * @param {Response} response - Successful semantic class-map response.
 * @returns {Promise<{ width: number, height: number, class_map: number[][], class_names: Object }>}
 * @example decodeSemanticPngResponse(await fetch("/api/semantic_segmentation/predict"))
 */
export const decodeSemanticPngResponse = async (response) => {
    const png = new Uint8Array(await response.arrayBuffer());
    const decoded = await decodeSemanticPngBytes(png);
    const width = Number(response.headers.get("X-Semantic-Width"));
    const height = Number(response.headers.get("X-Semantic-Height"));
    const namesHeader = response.headers.get("X-Semantic-Class-Names");
    if (
        decoded.width !== width
        || decoded.height !== height
        || !namesHeader
    ) {
        throw new Error("Semantic class-map PNG metadata is missing or inconsistent.");
    }

    let classNames;
    try {
        const encodedNames = Uint8Array.from(atob(namesHeader), (character) => character.charCodeAt(0));
        classNames = JSON.parse(new TextDecoder().decode(encodedNames));
    } catch {
        throw new Error("Semantic class-map class-name metadata is invalid.");
    }

    const classMap = Array.from({ length: height }, (_, row) => (
        Array.from(decoded.classIds.subarray(row * width, (row + 1) * width))
    ));
    return {
        width,
        height,
        class_map: classMap,
        class_names: classNames,
    };
};
