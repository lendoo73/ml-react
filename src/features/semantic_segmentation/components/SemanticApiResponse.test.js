import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [imageSource, webcamSource, pageSource] = await Promise.all([
    readFile(new URL("./SemanticSegmentationImage.jsx", import.meta.url), "utf8"),
    readFile(new URL("./SemanticSegmentationWebcam.jsx", import.meta.url), "utf8"),
    readFile(new URL("../pages/yolo26/Yolo26SemanticSegmentation.jsx", import.meta.url), "utf8"),
]);

test("semantic prediction sources omit the API response section", () => {
    assert.doesNotMatch(imageSource, /ApiResponseCard|setResponse|response,/);
    assert.doesNotMatch(webcamSource, /ApiResponseCard|webcam-response|ui\.apiResponse/);
    assert.match(pageSource, /<PredictVideo[\s\S]*?showApiResponse=\{false\}/);
});
