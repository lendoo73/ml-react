export const WebcamControlsFooter = ({
    isRunning,
    isTransitioning,
    onClick,
    startLabel,
    stopLabel,
    startingLabel,
    error,
}) => (
    <div className="flex items-center gap-3">
        <button
            type="button"
            onClick={onClick}
            disabled={isTransitioning}
            className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
            {isTransitioning && startingLabel
                ? startingLabel
                : isRunning ? stopLabel : startLabel}
        </button>
        {error ? <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p> : null}
    </div>
);
