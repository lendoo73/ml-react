import { FileUploader } from "./FileUploader.jsx";
import { UrlInput } from "./UrlInput.jsx";
import { SubHeader } from "../SubHeader.jsx";
import { FixedSpinner } from "./FixedSpinner.jsx";
import { useState } from "react";

export const ImageInputPanel = ({
    model,
    file,
    onFileSelect,
    imageUrl,
    setImageUrl,
    fileEndpoint,
    urlEndpoint,
    fileFieldName,
    queryParamName,
    queryParams,
    onResult,
    showHeader = true,
    randomImageLabel,
    randomImageLoadingLabel,
    onRandomImage,
    onPredictionStart,
    randomClassLabel,
    randomClassMatched,
    onRandomClassChange,
    loadingLabel,
    responseParser,
    onError,
    validateFile,
    validateUrl,
    networkErrorLabel,
}) => {
    const [isFileLoading, setIsFileLoading] = useState(false);
    const [isUrlLoading, setIsUrlLoading] = useState(false);
    const [randomClassInputKey, setRandomClassInputKey] = useState(0);
    return (
    <div className="relative flex w-full flex-col items-center">
        <FixedSpinner loading={isFileLoading || isUrlLoading} message="Processing..." />
        {showHeader ? <SubHeader content={model?.mode?.image?.subheader} className="text-center" /> : null}
        <div
            className="flex w-full flex-col items-center gap-4"
            style={isFileLoading || isUrlLoading ? { pointerEvents: "none", opacity: 0.6 } : undefined}
            aria-busy={isFileLoading || isUrlLoading}
        >
            <FileUploader
                label={model?.mode?.image?.uploadLabel}
                buttonText={model?.mode?.image?.chooseFile}
                accept="image/png,image/jpeg,image/webp"
                endpoint={fileEndpoint}
                fieldName={fileFieldName ?? model?.fileFieldName ?? "source"}
                queryParams={queryParams ?? model?.urlQueryParams ?? {}}
                responseParser={responseParser}
                file={file}
                onFileSelect={(nextFile) => {
                    setRandomClassInputKey((key) => key + 1);
                    onRandomClassChange?.("");
                    onPredictionStart?.();
                    onFileSelect?.(nextFile);
                }}
                onLoadingChange={setIsFileLoading}
                onResult={onResult}
                onError={onError}
                validateFile={validateFile}
                disabled={isUrlLoading}
            />
            <UrlInput
                key={randomClassInputKey}
                label={model?.urlInput?.label}
                buttonText={model?.urlInput?.buttonText}
                placeholder={model?.urlInput?.placeholder}
                imgUrl={imageUrl}
                setImgUrl={setImageUrl}
                endpoint={urlEndpoint}
                queryParamName={queryParamName ?? model?.queryParamName ?? "img_url"}
                queryParams={queryParams ?? model?.urlQueryParams ?? {}}
                responseParser={responseParser}
                validateUrl={validateUrl}
                networkErrorLabel={networkErrorLabel}
                inputId={`${model?.id ?? "model"}-image-url`}
                onResult={onResult}
                onLoadingChange={setIsUrlLoading}
                disabled={isFileLoading}
                mediaType="image"
                exampleLabel={randomImageLabel}
                exampleLoadingLabel={randomImageLoadingLabel}
                loadingLabel={loadingLabel}
                onExampleClick={onRandomImage}
                onPredictionStart={onPredictionStart}
                randomClassLabel={randomClassLabel}
                randomClassMatched={randomClassMatched}
                onRandomClassChange={onRandomClassChange}
            />
        </div>
    </div>
    );
};
