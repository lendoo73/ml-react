import { useEffect, useRef } from "react";

export const DepthOverlay = ({ canvas, opacity, label }) => {
    const ref = useRef(null);
    useEffect(() => {
        const target = ref.current;
        if (!target || !canvas) return;
        target.width = canvas.width;
        target.height = canvas.height;
        target.getContext("2d").drawImage(canvas, 0, 0);
    }, [canvas]);

    return <canvas ref={ref} role="img" aria-label={label} style={{ opacity }} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />;
};
