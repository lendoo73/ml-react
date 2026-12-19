import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const imageSource = await readFile(new URL("./SemanticSegmentationImage.jsx", import.meta.url), "utf8");

test("fullscreen semantic media fills the viewport while preserving the prediction aspect ratio", () => {
    assert.match(imageSource, /mediaClassName=\{isFullscreen \? "flex h-full w-full items-center justify-center" : ""\}/);
    assert.match(imageSource, /className=\{`relative mx-auto w-full overflow-hidden bg-black \$\{isFullscreen\s+\? "max-w-none rounded-none"\s+: "max-w-5xl rounded-xl"\}`\}/);
    assert.match(imageSource, /aspectRatio: `\$\{prediction\.width\} \/ \$\{prediction\.height\}`/);
    assert.match(
        imageSource,
        /width: isFullscreen[\s\S]*?`min\(100vw, calc\(100dvh \* \$\{prediction\.width \/ prediction\.height\}\)\)`/,
    );
});
