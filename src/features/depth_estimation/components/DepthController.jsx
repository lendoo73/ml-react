import { useEffect, useRef, useState } from "react";
import { PredictionController } from "../../../components/ui/PredictionController.jsx";

const DepthMaximumInput = ({ model, depthRange, onDepthRangeChange, maxLimit }) => {
    const [maxInput, setMaxInput] = useState(depthRange.max.toFixed(2));
    const [rangeError, setRangeError] = useState(false);
    const displayedLimit = maxLimit == null ? null : Number(maxLimit.toFixed(2));
    const validMaximum = (value) => {
        const number = Number(value);
        if (!value || !Number.isFinite(number) || number <= 0) return null;
        if (maxLimit != null && number > maxLimit) {
            return number === displayedLimit ? maxLimit : null;
        }
        return number;
    };
    return (
        <>
            <label className="flex flex-wrap items-center justify-between gap-2">
                <span>{model.result.maximum}</span>
                <input type="number" min="0" max={maxLimit == null ? undefined : Math.max(maxLimit, displayedLimit)} step="any"
                    value={maxInput} aria-label={model.result.maximum} aria-invalid={rangeError}
                    onChange={(event) => {
                        const value = event.target.value;
                        setMaxInput(value);
                        setRangeError(validMaximum(value) === null);
                    }}
                    onBlur={() => {
                        if (maxInput === depthRange.max.toFixed(2) && !rangeError) return;
                        const number = validMaximum(maxInput);
                        if (number !== null) {
                            setMaxInput(number.toFixed(2));
                            onDepthRangeChange({ ...depthRange, max: number });
                        }
                    }}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    className="w-16 min-w-0 rounded border border-gray-300 bg-white p-2 text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white" />
            </label>
            {rangeError ? <p role="alert" className="text-xs text-red-600 dark:text-red-400">{model.result.invalidMaximum}</p> : null}
        </>
    );
};

export const DepthController = ({ model, media, controlsFooter, depthRange, onDepthRangeChange, maxLimit }) => {
    const containerRef = useRef(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showDepth, setShowDepth] = useState(true);
    const [opacity, setOpacity] = useState(0.65);

    useEffect(() => {
        const update = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
        document.addEventListener("fullscreenchange", update);
        return () => document.removeEventListener("fullscreenchange", update);
    }, []);

    const toggleFullscreen = async () => {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await containerRef.current?.requestFullscreen();
    };

    return (
        <PredictionController
            containerRef={containerRef}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            className="grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem]"
            mediaClassName={isFullscreen ? "h-full w-full" : ""}
            media={media({ showDepth, opacity, isFullscreen })}
            annotationOptions={[{
                id: "depth-overlay",
                label: model.result.showOverlay,
                checked: showDepth,
                onChange: setShowDepth,
            }]}
            modelSections={[{
                id: "depth-range",
                title: model.result.range,
                content: (
                    <div className="space-y-3">
                        <div className="h-4 rounded" style={{ background: `linear-gradient(to right, #ff0000 0%, #ffff00 ${depthRange.stops[0] * 100}%, #00ff00 ${depthRange.stops[1] * 100}%, #0000ff ${depthRange.stops[2] * 100}%, #8000ff 100%)` }} aria-hidden="true" />
                        <div className="flex justify-between text-xs">
                            <span>0 m</span>
                            <span>{depthRange.max.toFixed(2)} m</span>
                        </div>
                        <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-600 dark:bg-gray-700/40">
                            <DepthMaximumInput key={depthRange.max} model={model} depthRange={depthRange} onDepthRangeChange={onDepthRangeChange} maxLimit={maxLimit} />
                            {maxLimit != null ? <p className="text-xs">{model.result.predictionMaximum}: {maxLimit.toFixed(2)} m</p> : null}
                        </div>
                        {[
                            { label: model.result.yellowStop, color: "#eab308" },
                            { label: model.result.greenStop, color: "#22c55e" },
                            { label: model.result.blueStop, color: "#2563eb" },
                        ].map(({ label, color }, index) => (
                            <label className="block rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-600 dark:bg-gray-700/40" key={label}>
                                <span>{label}: {(depthRange.stops[index] * depthRange.max).toFixed(2)} m</span>
                                <input type="range" min={index ? depthRange.stops[index - 1] + 0.001 : 0.001}
                                    max={index < 2 ? depthRange.stops[index + 1] - 0.001 : 0.999}
                                    step="any" value={depthRange.stops[index]} aria-label={label}
                                    onChange={(event) => {
                                        const stops = [...depthRange.stops];
                                        stops[index] = Number(event.target.value);
                                        onDepthRangeChange({ ...depthRange, stops });
                                    }}
                                    style={{ "--range-track-color": color, "--range-thumb-color": color }}
                                    className="w-full cursor-pointer" />
                            </label>
                        ))}
                        <p className="text-xs text-gray-600 dark:text-gray-400">{model.result.rangeHint}</p>
                    </div>
                ),
            }, {
                id: "depth-opacity",
                title: model.result.opacity,
                content: (
                    <label className="block">
                        <span className="text-sm">{Math.round(opacity * 100)}%</span>
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={opacity}
                            onChange={(event) => setOpacity(Number(event.target.value))}
                            aria-label={model.result.opacity}
                            className="w-full cursor-pointer accent-blue-600"
                        />
                    </label>
                ),
            }]}
            controlsFooter={controlsFooter}
        />
    );
};
