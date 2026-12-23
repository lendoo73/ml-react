import { useLayoutEffect, useRef, useState } from "react";
import { depthAtPosition, depthPositionFromPointer } from "../utils/depthMap.js";

export const DepthMeasurement = ({ prediction, labels, className, children }) => {
    const [position, setPosition] = useState(null);
    const containerRef = useRef(null);
    const labelRef = useRef(null);
    const width = prediction?.width;
    const height = prediction?.height;

    useLayoutEffect(() => {
        const container = containerRef.current;
        const label = labelRef.current;
        if (!container || !label || !position || !width || !height) return;

        const placeLabel = () => {
            const bounds = container.getBoundingClientRect();
            const scale = Math.min(bounds.width / width, bounds.height / height);
            const renderedWidth = width * scale;
            const renderedHeight = height * scale;
            const x = (bounds.width - renderedWidth) / 2 + position.x * renderedWidth;
            const y = (bounds.height - renderedHeight) / 2 + position.y * renderedHeight;
            const offset = Math.min(renderedWidth, renderedHeight) / 45 + 6;
            const left = Math.max(0, Math.min(bounds.width - label.offsetWidth, x - label.offsetWidth / 2));
            const above = y - offset - label.offsetHeight;
            const top = above >= 0 ? above : Math.min(bounds.height - label.offsetHeight, y + offset);
            label.style.left = `${left}px`;
            label.style.top = `${Math.max(0, top)}px`;
            label.style.visibility = "visible";
        };

        placeLabel();
        const observer = new ResizeObserver(placeLabel);
        observer.observe(container);
        observer.observe(label);
        return () => observer.disconnect();
    }, [position, width, height]);

    const handleClick = (event) => {
        if (!prediction || !["IMG", "VIDEO"].includes(event.target.tagName)) return;
        const nextPosition = depthPositionFromPointer(
            event.currentTarget.getBoundingClientRect(),
            prediction.width,
            prediction.height,
            event.clientX,
            event.clientY,
        );
        if (nextPosition) setPosition(nextPosition);
    };

    const handleKeyDown = (event) => {
        if (!prediction || event.target !== event.currentTarget) return;
        const direction = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
        }[event.key];
        if (!direction) return;
        event.preventDefault();
        setPosition((previous) => {
            const point = previous ?? { x: 0.5, y: 0.5 };
            return {
                x: Math.max(0, Math.min(1 - 0.5 / prediction.width, point.x + direction[0] / prediction.width)),
                y: Math.max(0, Math.min(1 - 0.5 / prediction.height, point.y + direction[1] / prediction.height)),
            };
        });
    };

    return (
        <div ref={containerRef} className={className} role="group" tabIndex={prediction ? 0 : undefined}
            aria-label={labels.measureHint} onClick={handleClick} onKeyDown={handleKeyDown}>
            {children}
            {prediction ? (
                <>
                    {position ? (
                        <p ref={labelRef} style={{ visibility: "hidden" }}
                            className="pointer-events-none absolute max-w-full rounded bg-black/80 px-2 py-1 text-xs text-white">
                            {`${labels.measuredDistance}: ${depthAtPosition(prediction, position).toFixed(2)} m`}
                        </p>
                    ) : (
                        <p className="pointer-events-none absolute left-2 top-2 max-w-[calc(100%-1rem)] rounded bg-black/80 px-2 py-1 text-xs text-white">
                            {labels.measureHint}
                        </p>
                    )}
                    {position ? (
                        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${prediction.width} ${prediction.height}`}
                            preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                            <circle cx={position.x * prediction.width} cy={position.y * prediction.height}
                                r={Math.min(prediction.width, prediction.height) / 45}
                                fill="none" stroke="black" strokeWidth="4" vectorEffect="non-scaling-stroke" />
                            <circle cx={position.x * prediction.width} cy={position.y * prediction.height}
                                r={Math.min(prediction.width, prediction.height) / 45}
                                fill="none" stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                        </svg>
                    ) : null}
                </>
            ) : null}
        </div>
    );
};
