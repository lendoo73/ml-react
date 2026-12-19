/**
 * Decodes a grayscale semantic class-ID PNG into its original byte-valued class IDs.
 *
 * @param {Uint8Array} pngBytes - Encoded lossless grayscale PNG bytes.
 * @returns {Promise<{ width: number, height: number, classIds: Uint8Array }>} Decoded map.
 * @example decodeSemanticPngBytes(new Uint8Array(pngResponse))
 */
export const decodeSemanticPngBytes = async (pngBytes) => {
    if (!(pngBytes instanceof Uint8Array) || pngBytes.length === 0) {
        throw new Error("Semantic class-map PNG data is empty.");
    }

    const bitmap = await createImageBitmap(new Blob([pngBytes], { type: "image/png" }));
    try {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Unable to decode semantic class-map PNG.");

        context.drawImage(bitmap, 0, 0);
        const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        const classIds = new Uint8Array(bitmap.width * bitmap.height);
        for (let pixel = 0; pixel < classIds.length; pixel += 1) {
            const offset = pixel * 4;
            if (data[offset] !== data[offset + 1] || data[offset] !== data[offset + 2]) {
                throw new Error("Semantic class-map PNG must contain grayscale class IDs.");
            }
            classIds[pixel] = data[offset];
        }

        return { width: bitmap.width, height: bitmap.height, classIds };
    } finally {
        bitmap.close();
    }
};
