import { readSemanticClassMapStream } from "./readSemanticClassMapStream.js";

export const readSemanticClassMapVideoResponse = (response, options) => (
    readSemanticClassMapStream(response, options?.onProgress)
);
