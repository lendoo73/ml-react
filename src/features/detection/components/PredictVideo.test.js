import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("semantic video overlay consumes the custom-overlay options passed by PredictVideo", async () => {
    const videoSource = await readFile(new URL("./PredictVideo.jsx", import.meta.url), "utf8");
    const semanticSource = await readFile(
        new URL("../../semantic_segmentation/pages/yolo26/Yolo26SemanticSegmentation.jsx", import.meta.url),
        "utf8",
    );

    assert.match(videoSource, /drawCustomOverlay\?\.\(ctx, frameForOverlay, \{\s*width: v\.videoWidth,[\s\S]*?showAnnotations: showBoxes,[\s\S]*?selectedClasses,[\s\S]*?\}\)/);
    assert.match(videoSource, /const getFrameSegmentations = \(frame\) => frame\?\.segmentations \?\? frame\?\.instance_segmentations \?\? \[\]/);
    assert.match(videoSource, /const segmentations = getFrameSegmentations\(frame\)/);
    assert.match(semanticSource, /const drawVideoOverlay = useCallback\(\(context, frame, options\) =>/);
    assert.match(semanticSource, /context\.drawImage\([\s\S]*?options\.width,[\s\S]*?options\.height,/);
});
