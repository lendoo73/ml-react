import { useCallback } from "react";
import { API_URL } from "../../../config/settings.js";
import { getRandomImageUrl } from "../../../services/mediaService.js";

export const fetchSemanticClassPreview = async (
    model,
    className,
    { fetchImpl = fetch, getImageUrl = getRandomImageUrl } = {},
) => {
    const { url: sourceUrl } = await getImageUrl(model, [className]);
    if (!sourceUrl) throw new Error(`No image found for class "${className}".`);

    const params = new URLSearchParams({
        source: sourceUrl,
        output: "image",
        model: model.apiModel,
    });
    const response = await fetchImpl(
        `${API_URL}/api/semantic_segmentation/predict?${params.toString()}`
    );
    if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.detail || `Semantic image preview failed with status ${response.status}.`);
    }

    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) {
        throw new Error("The semantic image preview endpoint did not return an image.");
    }

    return { blob, sourceUrl };
};

export const useSemanticSegmentationClassPreview = () => useCallback(
    (model, className) => fetchSemanticClassPreview(model, className),
    [],
);
