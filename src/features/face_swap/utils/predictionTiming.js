/**
 * Validate a stored timing history, retaining at most five successful durations.
 * @param {unknown} value Parsed storage value.
 * @returns {number[]} Positive durations in milliseconds.
 * @example readTimingSamples([1000, 2000]); // [1000, 2000]
 */
export const readTimingSamples = (value) => {
    if (!Array.isArray(value) || value.some((duration) => (
        !Number.isFinite(duration) || duration <= 0
    ))) {
        throw new Error("Invalid face-swap timing history.");
    }
    return value.slice(-5);
};

/**
 * Estimate a request duration from recent successful requests.
 * @param {number[]} samples Durations in milliseconds.
 * @returns {number|null} Mean duration, or null without history.
 * @example estimateDuration([1000, 2000]); // 1500
 */
export const estimateDuration = (samples) => (
    samples.length ? samples.reduce((sum, duration) => sum + duration, 0) / samples.length : null
);
