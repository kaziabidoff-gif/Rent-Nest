import { useRef, useState } from "react";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { ACCEPT_ATTRIBUTE, MAX_FILES, MAX_TOTAL_BYTES, formatBytes } from "./file-rules";

/** Drop zone, file picker and the list of chosen files. */
export function AgreementUpload({
  uid,
  files,
  disabled,
  onAdd,
  onRemove,
}: {
  uid: string;
  files: File[];
  disabled: boolean;
  onAdd: (files: FileList) => void;
  onRemove: (index: number) => void;
}) {
  const { t, lang } = useT();
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <div role="tabpanel" id={`${uid}-p-upload`} aria-labelledby={`${uid}-t-upload`}>
      <div
        className={`agr-drop${dragging ? " is-drag" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) onAdd(event.dataTransfer.files);
        }}
      >
        <Icon name="plus" size={28} />
        <p>{t("agr.upload.drop")}</p>
        <button
          type="button"
          className="button secondary"
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
        >
          {t("agr.upload.choose")}
        </button>
        <input
          ref={fileInput}
          type="file"
          hidden
          multiple
          accept={ACCEPT_ATTRIBUTE}
          onChange={(event) => {
            if (event.target.files) onAdd(event.target.files);
            event.target.value = "";
          }}
        />
        <p className="agr-muted">
          {t("agr.upload.hint", {
            count: formatNumber(lang, MAX_FILES),
            size: formatNumber(lang, MAX_TOTAL_BYTES / 1024 / 1024),
          })}
        </p>
      </div>
      {files.length > 0 && (
        <ul className="agr-files" aria-label={t("agr.tab.upload")}>
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <span className="agr-file-name">{file.name}</span>
              <span className="agr-muted">{formatBytes(file.size)}</span>
              <button
                type="button"
                aria-label={t("agr.upload.remove", { name: file.name })}
                disabled={disabled}
                onClick={() => onRemove(index)}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <p className="agr-muted">
          {formatBytes(totalBytes)} / {formatBytes(MAX_TOTAL_BYTES)}
        </p>
      )}
    </div>
  );
}
