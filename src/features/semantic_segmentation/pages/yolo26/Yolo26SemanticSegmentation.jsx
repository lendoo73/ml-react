import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "../../../../context/useLanguage.js";
import { ClassificationPageLayout } from "../../../classification/components/sections/ClassificationPageLayout.jsx";
import { Hero } from "../../../classification/components/sections/Hero.jsx";
import { SourceCards } from "../../../classification/components/sections/SourceCards.jsx";
import { ModelClassLabels } from "../../../../components/ModelClassLabels.jsx";
import { ModelInfoSection } from "../../../../components/ModelInfoSection.jsx";
import { PredictVideo } from "../../../detection/components/PredictVideo.jsx";
import { SemanticSegmentationImage } from "../../components/SemanticSegmentationImage.jsx";
import { SemanticSegmentationWebcam } from "../../components/SemanticSegmentationWebcam.jsx";
import { useSemanticSegmentationClassPreview } from "../../hooks/useSemanticSegmentationClassPreview.js";
import {
    createSemanticMaskCanvas,
    createSemanticMaskCanvasFromClassIds,
    getSemanticClassEntries,
    getSemanticVideoClassColors,
} from "../../utils/semanticSegmentationUtils.js";
import { readSemanticClassMapVideoResponse } from "../../utils/readSemanticVideoOutput.js";

const CITYSCAPES_DOCS_URL = "https://docs.ultralytics.com/datasets/semantic/cityscapes/";
const ADE20K_DOCS_URL = "https://docs.ultralytics.com/datasets/semantic/ade20k/";
const TASK_DOCS_URL = "https://docs.ultralytics.com/tasks/segment/";
const SAMPLE_IMAGE_URL = "https://images.pexels.com/photos/30313153/pexels-photo-30313153.jpeg";
const CLASS_MAP_OUTPUT = "class_map";
const SEMANTIC_VIDEO_SEARCH_TERMS = [
    "city traffic",
];

const DATASETS = {
    cityscapes: {
        model: "yolo26x-sem",
        classes: [
            "road", "sidewalk", "building", "wall", "fence", "pole", "traffic light",
            "traffic sign", "vegetation", "terrain", "sky", "person", "rider", "car",
            "truck", "bus", "train", "motorcycle", "bicycle",
        ],
    },
    ade20k: {
        model: "yolo26x-sem-ade20k",
        classes: [
            "wall", "building", "sky", "floor", "tree", "ceiling", "road", "bed",
            "windowpane", "grass", "cabinet", "sidewalk", "person", "earth", "door",
            "table", "mountain", "plant", "curtain", "chair", "car", "water",
            "painting", "sofa", "shelf", "house", "sea", "mirror", "rug", "field",
            "armchair", "seat", "fence", "desk", "rock", "wardrobe", "lamp",
            "bathtub", "railing", "cushion", "base", "box", "column", "signboard",
            "chest of drawers", "counter", "sand", "sink", "skyscraper",
            "fireplace", "refrigerator", "grandstand", "path", "stairs", "runway",
            "case", "pool table", "pillow", "screen door", "stairway", "river",
            "bridge", "bookcase", "blind", "coffee table", "toilet", "flower",
            "book", "hill", "bench", "countertop", "stove", "palm",
            "kitchen island", "computer", "swivel chair", "boat", "bar",
            "arcade machine", "hovel", "bus", "towel", "light", "truck", "tower",
            "chandelier", "awning", "streetlight", "booth", "television receiver",
            "airplane", "dirt track", "apparel", "pole", "land", "bannister",
            "escalator", "ottoman", "bottle", "buffet", "poster", "stage", "van",
            "ship", "fountain", "conveyor belt", "canopy", "washer", "plaything",
            "swimming pool", "stool", "barrel", "basket", "waterfall", "tent", "bag",
            "minibike", "cradle", "oven", "ball", "food", "step", "tank",
            "trade name", "microwave", "pot", "animal", "bicycle", "lake",
            "dishwasher", "screen", "blanket", "sculpture", "hood", "sconce", "vase",
            "traffic light", "tray", "ashcan", "fan", "pier", "crt screen", "plate",
            "monitor", "bulletin board", "shower", "radiator", "glass", "clock",
            "flag",
        ],
    },
};

export const Yolo26SemanticSegmentation = ({ model }) => {
    const { t } = useLanguage();
    const [selectedDatasetId, setSelectedDatasetId] = useState("cityscapes");
    const [activeSourceId, setActiveSourceId] = useState("image");
    const [classFilter, setClassFilter] = useState("");
    const [quickPreview, setQuickPreview] = useState(null);
    const [isQuickPreviewLoading, setIsQuickPreviewLoading] = useState(false);
    const [quickPreviewError, setQuickPreviewError] = useState("");
    const quickPreviewIdRef = useRef(0);
    const maskCacheRef = useRef({ frame: null, canvas: null });
    const fetchClassPreview = useSemanticSegmentationClassPreview();
    const dataset = DATASETS[selectedDatasetId];
    const filteredClasses = useMemo(() => {
        const query = classFilter.trim().toLowerCase();
        return dataset.classes.filter((className) => className.toLowerCase().includes(query));
    }, [classFilter, dataset.classes]);
    const pageModel = {
        ...model,
        apiPath: "semantic_segmentation",
        apiModel: dataset.model,
        classes: dataset.classes,
        queryParams: { output: CLASS_MAP_OUTPUT },
        samples: {
            ...model.samples,
            videoSearchTerms: SEMANTIC_VIDEO_SEARCH_TERMS,
        },
    };
    useEffect(() => () => {
        if (quickPreview?.previewUrl) URL.revokeObjectURL(quickPreview.previewUrl);
    }, [quickPreview]);

    const handleClassSelect = async (className) => {
        const requestId = quickPreviewIdRef.current + 1;
        quickPreviewIdRef.current = requestId;
        setIsQuickPreviewLoading(true);
        setQuickPreview(null);
        setQuickPreviewError("");
        try {
            const { blob, sourceUrl } = await fetchClassPreview(pageModel, className);
            if (requestId === quickPreviewIdRef.current) {
                setQuickPreview({
                    requestId,
                    className,
                    sourceUrl,
                    previewUrl: URL.createObjectURL(blob),
                });
            }
        } catch (previewError) {
            if (requestId === quickPreviewIdRef.current) {
                setQuickPreviewError(previewError.message || pageModel.classBrowser.quickPredictionError);
            }
        } finally {
            if (requestId === quickPreviewIdRef.current) setIsQuickPreviewLoading(false);
        }
    };
    const sources = ["image", "video", "webcam"].map((id) => ({
        id,
        name: pageModel.mode?.[id]?.name ?? id,
        description: pageModel.mode?.[id]?.description ?? "",
    }));
    const handleSourceSelect = (sourceId) => {
        setActiveSourceId(sourceId);
    };

    const drawVideoOverlay = useCallback((context, frame, options) => {
        const semanticPrediction = frame?.semantic_segmentation ?? frame;
        if (!options?.showAnnotations) return;
        const selectedSignature = [...(options.selectedClasses ?? [])].sort().join("|");
        if (
            maskCacheRef.current.frame !== frame
            || maskCacheRef.current.selectedSignature !== selectedSignature
        ) {
            const classEntries = frame?.mask_ids instanceof Uint8Array
                ? getSemanticClassEntries(
                    { class_map: [frame.class_ids], class_names: frame.class_names },
                    dataset.classes,
                )
                : getSemanticClassEntries(semanticPrediction, dataset.classes);
            const visibleIds = new Set(classEntries
                .filter(({ name }) => options.selectedClasses?.includes(name))
                .map(({ id }) => id));
            const canvas = frame?.mask_ids instanceof Uint8Array
                ? createSemanticMaskCanvasFromClassIds(
                    frame.mask_ids,
                    frame.width,
                    frame.height,
                    visibleIds,
                )
                : createSemanticMaskCanvas(semanticPrediction, visibleIds);
            maskCacheRef.current = {
                frame,
                selectedSignature,
                canvas,
            };
        }

        context.save();
        context.globalAlpha = 0.55;
        context.drawImage(
            maskCacheRef.current.canvas,
            0,
            0,
            options.width,
            options.height,
        );
        context.restore();
    }, [dataset.classes]);

    return (
        <ClassificationPageLayout>
            <Hero
                {...pageModel.hero}
                image="/images/semantic-segmentation-sample.jpg"
                imageHref={SAMPLE_IMAGE_URL}
                links={pageModel.links?.map((link) => ({
                    ...link,
                    href: link.id === "docs"
                        ? TASK_DOCS_URL
                        : link.id === "cityscapes" ? CITYSCAPES_DOCS_URL
                            : link.id === "ade20k" ? ADE20K_DOCS_URL : SAMPLE_IMAGE_URL,
                }))}
            />
            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                <label
                    htmlFor="semantic-segmentation-dataset"
                    className="mb-2 block text-sm font-semibold text-gray-800 dark:text-gray-100"
                >
                    {pageModel.datasetSelector.label}
                </label>
                <select
                    id="semantic-segmentation-dataset"
                    value={selectedDatasetId}
                    onChange={(event) => {
                        setSelectedDatasetId(event.target.value);
                        setClassFilter("");
                        quickPreviewIdRef.current += 1;
                        setQuickPreview(null);
                        setIsQuickPreviewLoading(false);
                        setQuickPreviewError("");
                    }}
                    className="w-full max-w-md cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                >
                    <option value="cityscapes">{pageModel.datasetSelector.cityscapes}</option>
                    <option value="ade20k">{pageModel.datasetSelector.ade20k}</option>
                </select>
            </section>
            <ModelInfoSection info={pageModel.info}>
                <div className="mt-5">
                    <h3 className="text-sm font-semibold">{pageModel.info.classesTitle}</h3>
                    <input
                        type="search"
                        value={classFilter}
                        onChange={(event) => setClassFilter(event.target.value)}
                        placeholder={t("ui.filterClassificationClasses")}
                        aria-label={t("ui.filterClassificationClasses")}
                        className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                    />
                    {filteredClasses.length > 0 ? (
                        <ModelClassLabels
                            classes={filteredClasses}
                            onSelectClass={handleClassSelect}
                            isLoading={isQuickPreviewLoading}
                        />
                    ) : (
                        <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
                            {pageModel.classBrowser.noMatches}
                        </p>
                    )}
                    {isQuickPreviewLoading ? (
                        <p className="mt-3 text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
                            {pageModel.classBrowser.quickPredictionLoading}
                        </p>
                    ) : null}
                    {quickPreviewError ? (
                        <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">
                        {quickPreviewError}
                        </p>
                    ) : null}
                    {quickPreview ? (
                    <div className="mt-6 border-t border-gray-200 pt-5 dark:border-gray-700">
                        <div className="mb-4 flex items-center justify-between gap-4">
                            <h3 className="text-lg font-semibold">
                                {pageModel.classBrowser.quickPreviewTitle}: {quickPreview.className}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setQuickPreview(null)}
                                className="cursor-pointer rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-700 dark:hover:text-white"
                                aria-label={t("ui.closePreview")}
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>
                        <a
                            href={quickPreview.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t("ui.openOriginalImage")}
                            className="block cursor-pointer"
                        >
                            <img
                                src={quickPreview.previewUrl}
                                alt={`${quickPreview.className} semantic segmentation preview`}
                                className="max-h-[36rem] w-full rounded-xl bg-black object-contain"
                            />
                        </a>
                    </div>
                    ) : null}
                </div>
            </ModelInfoSection>
            <SourceCards
                sources={sources}
                selectedSourceId={activeSourceId}
                onSelect={handleSourceSelect}
            />
            {activeSourceId === "image" ? (
                <SemanticSegmentationImage
                    key={selectedDatasetId}
                    model={pageModel}
                    dataset={dataset}
                    output={CLASS_MAP_OUTPUT}
                />
            ) : null}
            {activeSourceId === "video" ? (
                <PredictVideo
                    key={selectedDatasetId}
                    model={pageModel}
                    showApiResponse={false}
                    showClassCounts={false}
                    getClassColors={getSemanticVideoClassColors}
                    supportsConfidence={false}
                    supportsTracking={false}
                    showDefaultAnnotationOptions={false}
                    annotationToggleLabels={{
                        hide: pageModel.videoLabels.hideOverlay,
                        show: pageModel.videoLabels.showOverlay,
                    }}
                    drawCustomOverlay={drawVideoOverlay}
                    responseParser={readSemanticClassMapVideoResponse}
                    randomVideoSearchTerms={SEMANTIC_VIDEO_SEARCH_TERMS}
                    randomVideoLabel={pageModel.samples.videoLabel}
                    randomVideoHint={pageModel.samples.videoHint}
                />
            ) : null}
            {activeSourceId === "webcam" ? (
                <SemanticSegmentationWebcam
                    key={selectedDatasetId}
                    model={pageModel}
                    dataset={dataset}
                    output={CLASS_MAP_OUTPUT}
                />
            ) : null}
        </ClassificationPageLayout>
    );
};
