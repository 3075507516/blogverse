import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

import { useBlogStore } from "@/lib/blog-store";

export function ImageLightbox({
  images,
  index,
  title,
  onClose,
  onChangeIndex,
}: {
  images: string[];
  index: number | null;
  title?: string;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}) {
  const { t } = useBlogStore();
  const isOpen = index !== null && images.length > 0 && index >= 0 && index < images.length;

  useEffect(() => {
    if (!isOpen || index === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft" && images.length > 1) {
        onChangeIndex((index - 1 + images.length) % images.length);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        onChangeIndex((index + 1) % images.length);
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [images.length, index, isOpen, onChangeIndex, onClose]);

  if (!isOpen || index === null) return null;

  const currentSrc = images[index];
  const hasMultiple = images.length > 1;
  const goPrev = () => onChangeIndex((index - 1 + images.length) % images.length);
  const goNext = () => onChangeIndex((index + 1) % images.length);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/92 flex flex-col items-center justify-center p-3 sm:p-6 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={title || t("articleImages")}
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="w-full max-w-[1200px] flex items-center justify-between gap-3 pb-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2.5 py-1 rounded-md bg-white/15 text-[12px] font-extrabold tabular-nums shrink-0">
            {index + 1} / {images.length}
          </span>
          {title ? (
            <span className="text-[13px] font-bold text-white/85 truncate">{title}</span>
          ) : null}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={currentSrc}
            download={`${(title || "blogverse-image").replace(/[^\w\u4e00-\u9fa5-]+/g, "_")}-${index + 1}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[12px] font-bold transition-colors"
          >
            <Download size={15} />
            <span className="hidden sm:inline">{t("downloadImageLabel")}</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeLabel")}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main Full-Image Stage */}
      <div className="relative flex-1 w-full flex items-center justify-center min-h-0">
        {hasMultiple ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label={t("prevImageLabel")}
            className="absolute start-1 sm:start-4 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronLeft size={22} className="rtl:rotate-180" />
          </button>
        ) : null}

        <img
          src={currentSrc}
          alt={`${title || t("articleImages")} ${index + 1}`}
          onClick={(e) => e.stopPropagation()}
          className="max-w-[96vw] max-h-[82vh] w-auto h-auto object-contain rounded-lg shadow-2xl"
        />

        {hasMultiple ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label={t("nextImageLabel")}
            className="absolute end-1 sm:end-4 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronRight size={22} className="rtl:rotate-180" />
          </button>
        ) : null}
      </div>

      {/* Thumbnail Strip */}
      {hasMultiple ? (
        <div
          className="mt-3 flex items-center gap-2 overflow-x-auto max-w-full py-1 px-2"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onChangeIndex(i)}
              className={`w-12 h-12 rounded-md overflow-hidden shrink-0 border-2 cursor-pointer transition-all ${
                i === index ? "border-white scale-105 opacity-100" : "border-transparent opacity-55 hover:opacity-85"
              }`}
            >
              <img src={src} alt={`${i + 1}`} className="w-full h-full object-contain bg-black/60" />
            </button>
          ))}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
