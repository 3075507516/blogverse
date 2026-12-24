import { CloudUpload, Images, Info, Maximize2, Send, X } from "lucide-react";
import { useMemo, useState } from "react";

import { TOPIC_LABEL_KEYS, TopicPill } from "@/components/BlogUI";
import { ImageLightbox } from "@/components/ImageLightbox";
import type { Article, Topic } from "@/lib/blog-data";
import { type BlogDraft, useBlogStore } from "@/lib/blog-store";
import { pickLocalImages } from "@/lib/image-picker";
import { getContrastText } from "@/lib/theme-presets";

const writableTopics: Exclude<Topic, "全部">[] = ["工作", "生活", "科技", "设计"];

export function WritePage({
  editId,
  onNavigateArticle,
}: {
  editId?: string;
  onNavigateArticle: (id: string) => void;
}) {
  const { draft, isDraftLoaded, getArticle, isAdmin, t } = useBlogStore();

  if (!isDraftLoaded) {
    return (
      <div className="flex items-center justify-center py-24">
        <p className="text-[13px] font-bold text-[#7E899E]">{t("restoringDraft")}</p>
      </div>
    );
  }

  const editingArticle = editId ? getArticle(editId) : undefined;

  return (
    <WriteEditor
      key={editId ? `edit-${editId}` : "new-draft"}
      initialDraft={draft}
      editingArticle={editingArticle}
      isAdmin={isAdmin}
      onNavigateArticle={onNavigateArticle}
    />
  );
}

function WriteEditor({
  initialDraft,
  editingArticle,
  isAdmin,
  onNavigateArticle,
}: {
  initialDraft: BlogDraft | null;
  editingArticle?: Article;
  isAdmin: boolean;
  onNavigateArticle: (id: string) => void;
}) {
  const {
    saveDraft,
    clearDraft,
    draftSavedAt,
    createArticle,
    updateArticle,
    uploadImageAsset,
    displayAuthorName,
    layoutMode,
    theme,
    t,
  } = useBlogStore();

  const isEditing = Boolean(editingArticle);
  const isDesktop = layoutMode === "desktop";

  const [title, setTitle] = useState(
    isEditing && editingArticle ? editingArticle.title : (initialDraft?.title ?? ""),
  );
  const [body, setBody] = useState(
    isEditing && editingArticle
      ? editingArticle.sections.map((s) => `${s.heading}\n${s.paragraphs.join("\n")}`).join("\n\n")
      : (initialDraft?.body ?? ""),
  );
  const [topic, setTopic] = useState<Exclude<Topic, "全部">>(
    isEditing && editingArticle ? editingArticle.topic : (initialDraft?.topic ?? "生活"),
  );
  const [images, setImages] = useState<string[]>(
    isEditing && editingArticle ? (editingArticle.images || []) : (initialDraft?.images || []),
  );
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [publishToast, setPublishToast] = useState("");
  const [uploadingImages, setUploadingImages] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const wordCount = useMemo(() => title.trim().length + body.trim().length, [body, title]);
  const primaryContrast = getContrastText(theme.primary);

  const handlePickImages = async () => {
    const picked = await pickLocalImages(true);
    if (picked.length > 0) {
      setUploadingImages(true);
      try {
        const resolved = await Promise.all(picked.map((uri) => uploadImageAsset(uri)));
        setImages((prev) => [...prev, ...resolved]);
      } finally {
        setUploadingImages(false);
      }
    }
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePublish = () => {
    if (!title.trim()) {
      setPublishToast(t("toastNeedTitle"));
      return;
    }
    if (!body.trim()) {
      setPublishToast(t("toastNeedBody"));
      return;
    }

    const rawParagraphs = body.split("\n\n").filter(Boolean);
    const sections = rawParagraphs.map((paraBlock, idx) => {
      const lines = paraBlock.split("\n").filter(Boolean);
      const heading = lines.length > 1 ? lines[0] : `${idx + 1}`;
      const paragraphs = lines.length > 1 ? lines.slice(1) : lines;
      return { heading, paragraphs };
    });

    if (isEditing && editingArticle) {
      updateArticle(editingArticle.id, {
        title: title.trim(),
        topic,
        excerpt: body.slice(0, 90).replace(/\n/g, " ") + "…",
        images,
        sections,
      });
      setPublishToast(t("toastUpdated"));
      setTimeout(() => {
        onNavigateArticle(editingArticle.id);
      }, 600);
    } else {
      const id = createArticle({
        title: title.trim(),
        topic,
        excerpt: body.slice(0, 90).replace(/\n/g, " ") + "…",
        author: {
          name: displayAuthorName,
          role: t("authorPenRole"),
          initials: displayAuthorName.slice(0, 1),
          tone: theme.accentSoft,
        },
        accent: theme.accent,
        accentSoft: theme.accentSoft,
        images,
        sections,
      });
      clearDraft();
      setPublishToast(t("toastPublished"));
      setTimeout(() => {
        onNavigateArticle(id);
      }, 600);
    }
  };

  const editorPanel = (
    <div
      className="p-[18px] min-h-[460px] flex flex-col"
      style={{
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
        borderWidth: theme.borderWidth,
        borderStyle: theme.borderStyle || "solid",
        borderRadius: theme.borderRadius,
        boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        backdropFilter: theme.backdropBlur ? "blur(12px)" : undefined,
      }}
    >
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t("titlePlaceholder")}
        maxLength={64}
        className="w-full bg-transparent outline-none text-[21px] leading-[30px] font-black tracking-tight py-1"
        style={{ color: theme.text }}
      />
      <div className="h-[1px] my-3.5" style={{ backgroundColor: theme.border }} />

      <p className="text-[11px] font-black tracking-wider" style={{ color: theme.subText }}>
        {t("selectTopic")}
      </p>
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2.5 pb-3">
        {writableTopics.map((item) => (
          <TopicPill
            key={item}
            topic={item}
            selected={topic === item}
            onClick={() => setTopic(item)}
          />
        ))}
      </div>

      {/* Multiple Local Images (uploads to bound bucket if connected) */}
      <div className="my-2.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-black tracking-wider" style={{ color: theme.subText }}>
            {t("articleImages")} ({images.length} {t("imagesUnit")})
          </span>
          <button
            type="button"
            disabled={uploadingImages}
            onClick={() => void handlePickImages()}
            className="flex items-center gap-1.5 px-3 py-2 text-[11.5px] font-extrabold cursor-pointer transition-transform active:scale-95 disabled:opacity-60"
            style={{
              backgroundColor: theme.accentSoft,
              color: theme.accent,
              borderRadius: theme.borderRadius === 0 ? 0 : 10,
            }}
          >
            <Images size={15} />
            <span>{t("selectLocalImages")}</span>
          </button>
        </div>

        {images.length > 0 ? (
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-2">
            {images.map((imgUri, index) => (
              <div key={index} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(index)}
                  aria-label={t("fullImageHint")}
                  className="w-28 h-24 flex items-center justify-center p-1 cursor-zoom-in overflow-hidden"
                  style={{
                    backgroundColor: theme.accentSoft,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderStyle: theme.borderStyle || "solid",
                    borderRadius: theme.borderRadius === 0 ? 0 : 12,
                  }}
                >
                  <img
                    src={imgUri}
                    alt={`${t("articleImages")} ${index + 1}`}
                    className="max-w-full max-h-full w-auto h-auto object-contain block"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveImage(index)}
                  aria-label="Remove image"
                  className="absolute -top-1.5 -end-1.5 w-6 h-6 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={t("contentPlaceholder")}
        maxLength={8000}
        className="w-full flex-1 bg-transparent outline-none text-[15px] leading-[25px] min-h-[210px] pt-2 resize-y"
        style={{ color: theme.text }}
      />

      <div
        className="flex items-center justify-between border-t pt-3 mt-3.5"
        style={{ borderColor: theme.border }}
      >
        <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
          {wordCount} {t("charCount")}
        </span>
        <span className="text-[11px]" style={{ color: theme.subText }}>
          {isAdmin ? t("editorAdminHint") : t("editorDraftHint")}
        </span>
      </div>
    </div>
  );

  const previewPanel = (
    <div
      className="p-[22px] min-h-[460px]"
      style={{
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
        borderWidth: theme.borderWidth,
        borderStyle: theme.borderStyle || "solid",
        borderRadius: theme.borderRadius,
        boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        backdropFilter: theme.backdropBlur ? "blur(12px)" : undefined,
      }}
    >
      <span
        className="inline-block px-2.5 py-1 text-[11px] font-black"
        style={{
          backgroundColor: theme.accentSoft,
          color: theme.accent,
          borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
        }}
      >
        {t(TOPIC_LABEL_KEYS[topic]) || topic}
      </span>
      <h2
        className="text-[26px] leading-[35px] font-black tracking-tight mt-4"
        style={{ color: theme.text }}
      >
        {title || t("previewTitleFallback")}
      </h2>
      <p className="text-[12px] mt-2.5" style={{ color: theme.subText }}>
        {displayAuthorName} · {t("justNow")}
      </p>

      {images.length > 0 ? (
        <div className="flex flex-col gap-3 mt-4">
          {images.map((img, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setLightboxIndex(i)}
              aria-label={t("fullImageHint")}
              className="group relative w-full flex items-center justify-center p-1.5 cursor-zoom-in overflow-hidden"
              style={{
                backgroundColor: theme.accentSoft,
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: theme.borderStyle || "solid",
                borderRadius: theme.borderRadius === 0 ? 0 : 12,
              }}
            >
              <img
                src={img}
                alt={`Preview ${i + 1}`}
                className="w-full h-auto max-h-[70vh] object-contain block"
                style={{ borderRadius: theme.borderRadius === 0 ? 0 : 8 }}
              />
              <span className="absolute bottom-2.5 end-2.5 inline-flex items-center gap-1 bg-black/70 text-white text-[10.5px] font-extrabold px-2 py-0.5 rounded-md opacity-90 group-hover:opacity-100">
                <Maximize2 size={11} />
                <span>
                  {i + 1} / {images.length}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="h-[1px] my-[18px]" style={{ backgroundColor: theme.border }} />
      <p
        className="text-[15px] leading-[26px] whitespace-pre-wrap"
        style={{ color: body ? theme.text : "#A3ABBA" }}
      >
        {body || t("previewBodyFallback")}
      </p>
    </div>
  );

  return (
    <div className="px-4 sm:px-5 pt-4 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-black tracking-[1.1px]" style={{ color: theme.subText }}>
            {isEditing ? t("writeEyebrowEdit") : t("writeEyebrowNew")}
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-black tracking-tight mt-1" style={{ color: theme.text }}>
            {isEditing ? t("writeEditTitle") : t("writeNewTitle")}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {!isEditing ? (
            <button
              type="button"
              onClick={() => saveDraft({ title, body, topic, images })}
              className="flex items-center gap-1.5 px-3.5 py-2.5 text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: theme.accentSoft,
                color: theme.accent,
                borderRadius: theme.borderRadius === 0 ? 0 : 12,
              }}
            >
              <CloudUpload size={16} />
              <span>{t("saveDraft")}</span>
            </button>
          ) : null}

          {isAdmin ? (
            <button
              type="button"
              onClick={handlePublish}
              className="flex items-center gap-1.5 px-4 py-2.5 text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: theme.borderRadius === 0 ? 0 : 12,
              }}
            >
              <Send size={15} />
              <span>{isEditing ? t("saveChangesButton") : t("publishButton")}</span>
            </button>
          ) : null}
        </div>
      </header>

      {!isAdmin ? (
        <div
          className="flex items-center gap-2 p-3 mt-3.5"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.border,
            borderWidth: theme.borderWidth,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius,
          }}
        >
          <Info size={18} style={{ color: theme.accent }} className="shrink-0" />
          <p className="text-[12px] leading-[17px]" style={{ color: theme.subText }}>
            {t("visitorNotice")}
          </p>
        </div>
      ) : null}

      {/* Mobile: Edit/Preview Switcher; Desktop: Split-pane Side-by-Side */}
      {!isDesktop ? (
        <>
          <div
            className="inline-flex gap-1 mt-4 p-1"
            style={{
              backgroundColor: theme.cardBg,
              borderColor: theme.border,
              borderWidth: theme.borderWidth,
              borderStyle: theme.borderStyle || "solid",
              borderRadius: theme.borderRadius === 0 ? 0 : 12,
            }}
          >
            <button
              type="button"
              onClick={() => setMode("edit")}
              className="px-4 py-2 text-[12px] font-extrabold cursor-pointer transition-colors"
              style={{
                backgroundColor: mode === "edit" ? theme.primary : "transparent",
                color: mode === "edit" ? primaryContrast : theme.subText,
                borderRadius: theme.borderRadius === 0 ? 0 : 9,
              }}
            >
              {t("modeEdit")}
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className="px-4 py-2 text-[12px] font-extrabold cursor-pointer transition-colors"
              style={{
                backgroundColor: mode === "preview" ? theme.primary : "transparent",
                color: mode === "preview" ? primaryContrast : theme.subText,
                borderRadius: theme.borderRadius === 0 ? 0 : 9,
              }}
            >
              {t("modePreview")}
            </button>
          </div>
          <div className="mt-4">{mode === "edit" ? editorPanel : previewPanel}</div>
        </>
      ) : (
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {editorPanel}
          {previewPanel}
        </div>
      )}

      {publishToast ? (
        <p className="text-center text-[12px] font-extrabold mt-3.5" style={{ color: theme.accent }}>
          {publishToast}
        </p>
      ) : draftSavedAt && !isEditing ? (
        <p className="text-center text-[12px] font-extrabold mt-3.5" style={{ color: theme.accent }}>
          {t("draftSavedPrefix")} · {draftSavedAt}
        </p>
      ) : null}

      <ImageLightbox
        images={images}
        index={lightboxIndex}
        title={title || t("articleImages")}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}
