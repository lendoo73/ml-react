import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { API_URL } from "../../../../config/settings.js";
import { ModelClassLabels } from "../../../../components/ModelClassLabels.jsx";
import { ModelInfoSection } from "../../../../components/ModelInfoSection.jsx";
import { ClassificationPageLayout } from "../../../classification/components/sections/ClassificationPageLayout.jsx";
import { Hero } from "../../../classification/components/sections/Hero.jsx";
import { SourceCards } from "../../../classification/components/sections/SourceCards.jsx";
import { getRandomImageUrl } from "../../../../services/mediaService.js";
import { DepthImage } from "../../components/DepthImage.jsx";
import { DepthVideo } from "../../components/DepthVideo.jsx";
import { DepthWebcam } from "../../components/DepthWebcam.jsx";
import { DepthOverlay } from "../../components/DepthOverlay.jsx";
import { colorizeDepthMap } from "../../utils/depthMap.js";

const SEARCH_TERMS = [
    "street scene", "landscape", "indoor room",
    "forest trail", "mountain landscape", "beach shoreline", "countryside road",
    "city skyline", "urban traffic", "bridge", "tunnel", "parking garage",
    "train station", "airport terminal", "shopping mall", "supermarket aisle",
    "office interior", "kitchen interior", "living room", "staircase",
    "warehouse interior", "construction site",
    "traffic intersection", "people walking", "warehouse forklift", "warehouse vehicle",
    "vehicle reverse parking", "car parking", "rear view parking",
];
const API_ENDPOINT = `${API_URL}/api/depth_estimation/predict`;
const DOCS_URL = "https://docs.ultralytics.com/tasks/depth";
const HERO_IMAGE = "/images/depth_estimation-sample.avif";
const RANGE_STORAGE_KEY = "depth-color-stops";

const getInitialDepthRange = () => {
    try {
        const stored = JSON.parse(localStorage.getItem(RANGE_STORAGE_KEY));
        if (Array.isArray(stored) && stored.length === 3 && stored.every(Number.isFinite)
            && stored[0] > 0 && stored[0] < stored[1] && stored[1] < stored[2] && stored[2] < 1) {
            return { max: 10, stops: stored };
        }
    } catch (error) {
        console.warn("Unable to read the saved depth color range.", error);
    }
    return { max: 10, stops: [0.25, 0.5, 0.75] };
};

export const Yolo26DepthEstimation = ({ model }) => {
    const [activeSource, setActiveSource] = useState("image");
    const [depthRange, setDepthRange] = useState(getInitialDepthRange);
    const [maxLimit, setMaxLimit] = useState(null);
    const [filter, setFilter] = useState("");
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const requestId = useRef(0);
    const labels = model.samples.subjects;
    const filteredLabels = labels.filter((label) => label.toLowerCase().includes(filter.trim().toLowerCase()));
    const previewCanvas = useMemo(() => preview
        ? colorizeDepthMap(preview.prediction, depthRange).canvas
        : null, [preview, depthRange]);

    const updateDepthRange = (range) => {
        setDepthRange(range);
        try {
            localStorage.setItem(RANGE_STORAGE_KEY, JSON.stringify(range.stops));
        } catch (storageError) {
            console.warn("Unable to save the depth color range.", storageError);
        }
    };
    const initializeDepthMaximum = (maximum, bounded = true) => {
        setDepthRange((current) => ({ ...current, max: maximum }));
        setMaxLimit(bounded ? maximum : null);
    };

    useEffect(() => () => {
        requestId.current += 1;
    }, []);
    const selectSubject = async (label) => {
        const id = ++requestId.current;
        setPreview(null);
        setError("");
        setLoading(true);
        try {
            const term = SEARCH_TERMS[labels.indexOf(label)];
            const { url, previewUrl } = await getRandomImageUrl(model, [term]);
            const imageUrl = previewUrl || url;
            const params = new URLSearchParams({ source: imageUrl, output: "json" });
            const response = await fetch(`${API_ENDPOINT}?${params}`);
            if (!response.ok) throw new Error(`${model.errors.preview} (${response.status})`);
            const prediction = colorizeDepthMap(await response.json(), depthRange).prediction;
            if (requestId.current === id) setPreview({ prediction, sourceUrl: url, imageUrl, label });
        } catch (previewError) {
            if (requestId.current === id) {
                setError(previewError instanceof TypeError ? model.errors.requestUnavailable : previewError.message || model.errors.preview);
            }
        } finally {
            if (requestId.current === id) setLoading(false);
        }
    };
    const sources = ["image", "video", "webcam"].map((id) => ({
        id,
        name: model.mode[id].name,
        description: model.mode[id].description,
    }));

    return (
        <ClassificationPageLayout>
            <Hero {...model.hero} image={HERO_IMAGE} imageHref={HERO_IMAGE} links={[{ id: "docs", label: model.docsLabel, href: DOCS_URL }]} />
            <ModelInfoSection info={model.info}>
                <label htmlFor="depth-search" className="mt-5 block text-sm font-semibold">{model.samples.previewTitle}</label>
                <input
                    id="depth-search"
                    type="search"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    placeholder={model.samples.filter}
                    className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                />
                <ModelClassLabels classes={filteredLabels} onSelectClass={selectSubject} isLoading={loading} />
                {!filteredLabels.length ? <p className="mt-3 text-sm">{model.samples.noMatches}</p> : null}
                {loading ? <p className="mt-3 text-sm" aria-live="polite">{model.samples.previewLoading}</p> : null}
                {error ? <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
                {preview ? (
                    <div className="mt-6 border-t border-gray-200 pt-5 dark:border-gray-700">
                        <div className="mb-4 flex items-center justify-between gap-4">
                            <h3 className="text-lg font-semibold">{model.samples.previewTitle}: {preview.label}</h3>
                            <button type="button" onClick={() => setPreview(null)} aria-label={model.samples.closePreview} className="cursor-pointer rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-700"><X className="h-5 w-5" /></button>
                        </div>
                        <a href={preview.sourceUrl} target="_blank" rel="noreferrer" className="relative block cursor-pointer overflow-hidden rounded-xl bg-black">
                            <img src={preview.imageUrl} alt={model.result.sourceAlt} className="max-h-[36rem] w-full object-contain" />
                            <DepthOverlay canvas={previewCanvas} label={model.result.depthAlt} opacity={0.65} />
                        </a>
                    </div>
                ) : null}
            </ModelInfoSection>
            <SourceCards sources={sources} selectedSourceId={activeSource} onSelect={setActiveSource} />
            {activeSource === "image" ? <DepthImage model={model} endpoint={API_ENDPOINT} searchTerms={SEARCH_TERMS} depthRange={depthRange} onDepthRangeChange={updateDepthRange} onDepthMaximum={initializeDepthMaximum} maxLimit={maxLimit} /> : null}
            {activeSource === "video" ? <DepthVideo model={model} endpoint={`${API_ENDPOINT}/video`} searchTerms={SEARCH_TERMS} depthRange={depthRange} onDepthRangeChange={updateDepthRange} onDepthMaximum={initializeDepthMaximum} maxLimit={maxLimit} /> : null}
            {activeSource === "webcam" ? <DepthWebcam model={model} endpoint={`${API_ENDPOINT}/webcam`} depthRange={depthRange} onDepthRangeChange={updateDepthRange} onDepthMaximum={initializeDepthMaximum} /> : null}
        </ClassificationPageLayout>
    );
};
