import assert from "node:assert/strict";
import test from "node:test";

globalThis.window = { location: { origin: "http://localhost:5173" } };
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => ({ json: async () => ({ API_URL: "https://api.example.test" }) });
const { fetchSemanticClassPreview } = await import("./useSemanticSegmentationClassPreview.js");
globalThis.fetch = originalFetch;

test("requests an image preview for the exact selected class", async () => {
    const model = { apiModel: "yolo26x-sem-ade20k" };
    const sourceUrl = "https://images.pexels.com/photos/123/image.jpg";
    const imageBlob = new Blob(["jpeg"], { type: "image/jpeg" });
    let requestUrl;

    const preview = await fetchSemanticClassPreview(model, "traffic light", {
        getImageUrl: async (receivedModel, searchTerms) => {
            assert.equal(receivedModel, model);
            assert.deepEqual(searchTerms, ["traffic light"]);
            return { url: sourceUrl, query: "street lighting" };
        },
        fetchImpl: async (url) => {
            requestUrl = new URL(url);
            return { ok: true, blob: async () => imageBlob };
        },
    });

    assert.equal(requestUrl.pathname, "/api/semantic_segmentation/predict");
    assert.equal(requestUrl.searchParams.get("source"), sourceUrl);
    assert.equal(requestUrl.searchParams.get("model"), model.apiModel);
    assert.equal(requestUrl.searchParams.get("output"), "image");
    assert.equal(requestUrl.searchParams.has("conf"), false);
    assert.equal(preview.sourceUrl, sourceUrl);
    assert.equal(preview.blob, imageBlob);
});
