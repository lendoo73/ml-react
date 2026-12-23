import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [
    imageSource,
    pageSource,
    classSelectorSource,
    englishTranslations,
    frenchTranslations,
    webcamSource,
    controllerSource,
    webcamPredictorSource,
    videoSource,
] = await Promise.all([
    readFile(new URL("./SemanticSegmentationImage.jsx", import.meta.url), "utf8"),
    readFile(new URL("../pages/yolo26/Yolo26SemanticSegmentation.jsx", import.meta.url), "utf8"),
    readFile(new URL("../../../components/ui/ClassSelector.jsx", import.meta.url), "utf8"),
    readFile(new URL("../../../content/translations/en/models.js", import.meta.url), "utf8"),
    readFile(new URL("../../../content/translations/fr/models.js", import.meta.url), "utf8"),
    readFile(new URL("./SemanticSegmentationWebcam.jsx", import.meta.url), "utf8"),
    readFile(new URL("../../../components/ui/PredictionController.jsx", import.meta.url), "utf8"),
    readFile(new URL("../../detection/components/WebcamPredictor.jsx", import.meta.url), "utf8"),
    readFile(new URL("../../detection/components/PredictVideo.jsx", import.meta.url), "utf8"),
]);

test("semantic class controller uses localized semantic labels without pixel counts", () => {
    assert.match(imageSource, /title: model\.imageResult\.semanticClasses/);
    assert.doesNotMatch(imageSource, /entry\.count/);
    assert.match(englishTranslations, /semanticClasses: "Semantic classes"/);
    assert.match(frenchTranslations, /semanticClasses: "Classes sémantiques"/);
});

test("semantic video opts out of class counts while other models retain them by default", () => {
    assert.match(pageSource, /<PredictVideo[\s\S]*?showClassCounts=\{false\}/);
    assert.match(classSelectorSource, /showCounts = true/);
    assert.match(classSelectorSource, /showCount=\{showCounts\}/);
});

test("semantic video supplies mask colors to the shared class selector", () => {
    assert.match(pageSource, /getClassColors=\{getSemanticVideoClassColors\}/);
    assert.match(videoSource, /classColors=\{classColors\}/);
    assert.match(classSelectorSource, /classColors\?\.get\(className\) \?\? getAnnotationColor\(className\)/);
});

test("semantic webcam reuses the shared footer after all controller sections", () => {
    const annotationOptions = controllerSource.indexOf("annotationOptions.map");
    const controlsFooter = controllerSource.indexOf("{controlsFooter}");

    assert.ok(annotationOptions >= 0);
    assert.ok(controlsFooter > annotationOptions);
    assert.match(webcamSource, /controlsFooter=\{\([\s\S]*?<WebcamControlsFooter/);
    assert.doesNotMatch(webcamSource, /id: "webcam-controls"/);
    assert.match(webcamPredictorSource, /<WebcamControlsFooter/);
});
