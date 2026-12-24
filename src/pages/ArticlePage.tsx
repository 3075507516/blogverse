import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  Edit3,
  Heart,
  Maximize2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { Avatar, BrandMark, TOPIC_LABEL_KEYS } from "@/components/BlogUI";
import { ImageLightbox } from "@/components/ImageLightbox";
import { useBlogStore } from "@/lib/blog-store";
import { getContrastText } from "@/lib/theme-presets";

export function ArticlePage({
  articleId,
  onBack,
  onEdit,
  onDeleted,
}: {
  articleId: string;
  onBack: () => void;
  onEdit: (id: string) => void;
  onDeleted: () => void;
}) {
  const {
    getArticle,
    savedIds,
    likedIds,
    readIds,
    toggleSaved,
    toggleLiked,
    markRead,
    deleteArticle,
    isAdmin,
    theme,
    t,
  } = useBlogStore();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const article = getArticle(articleId);

  if (!article) {
    return (
      <div className="flex flex-col items-center justify-center py-28 gap-3.5 px-6">
        <BrandMark />
        <p className="text-[16px] font-extrabold" style={{ color: theme.text }}>
          {t("articleNotFound")}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2.5 text-[13px] font-extrabold cursor-pointer"
          style={{
            backgroundColor: theme.primary,
            color: getContrastText(theme.primary),
            borderRadius: theme.borderRadius === 0 ? 0 : 12,
          }}
        >
          {t("backButton")}
        </button>
      </div>
    );
  }

  const isSaved = savedIds.includes(article.id);
  const isLiked = likedIds.includes(article.id);
  const isRead = readIds.includes(article.id);
  const accentColor = article.accent || theme.accent;
  const accentSoftColor = article.accentSoft || theme.accentSoft;
  const primaryContrast = getContrastText(theme.primary);
  const topicLabel = t(TOPIC_LABEL_KEYS[article.topic]) || article.topic;

  const handleDelete = () => {
    deleteArticle(article.id);
    setShowDeleteModal(false);
    onDeleted();
  };

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-5 pt-4 pb-12">
      {/* Navigation Bar */}
      <nav className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label={t("backButton")}
          className="w-[42px] h-[42px] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.border,
            borderWidth: theme.borderWidth,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius === 0 ? 0 : 14,
          }}
        >
          <ArrowLeft size={20} style={{ color: theme.text }} className="rtl:rotate-180" />
        </button>

        <BrandMark compact />

        <div className="flex items-center gap-2">
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => onEdit(article.id)}
                aria-label={t("editArticleLabel")}
                className="w-[42px] h-[42px] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: theme.cardBg,
                  borderColor: theme.border,
                  borderWidth: theme.borderWidth,
                  borderStyle: theme.borderStyle || "solid",
                  borderRadius: theme.borderRadius === 0 ? 0 : 14,
                }}
              >
                <Edit3 size={18} style={{ color: theme.accent }} />
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                aria-label={t("deleteArticleLabel")}
                className="w-[42px] h-[42px] flex items-center justify-center bg-[#FFF0F0] border border-[#FFE2E2] cursor-pointer transition-transform active:scale-95"
                style={{ borderRadius: theme.borderRadius === 0 ? 0 : 14 }}
              >
                <Trash2 size={18} className="text-[#E6675B]" />
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => toggleSaved(article.id)}
            aria-label={isSaved ? t("savedActionLabel") : t("saveActionLabel")}
            className="w-[42px] h-[42px] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: theme.cardBg,
              borderColor: theme.border,
              borderWidth: theme.borderWidth,
              borderStyle: theme.borderStyle || "solid",
              borderRadius: theme.borderRadius === 0 ? 0 : 14,
            }}
          >
            <Bookmark
              size={19}
              fill={isSaved ? accentColor : "none"}
              style={{ color: isSaved ? accentColor : theme.text }}
            />
          </button>
        </div>
      </nav>

      {/* Banner or Image Gallery */}
      {article.images && article.images.length > 0 ? (
        <div className="mt-4 flex flex-col gap-3">
          {article.images.map((imgUri, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setLightboxIndex(index)}
              aria-label={t("fullImageHint")}
              className="group relative w-full overflow-hidden flex items-center justify-center p-1.5 cursor-zoom-in transition-shadow hover:shadow-md"
              style={{
                backgroundColor: accentSoftColor,
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: theme.borderStyle || "solid",
                borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 20),
              }}
            >
              <img
                src={imgUri}
                alt={`${article.title} ${index + 1}`}
                className="w-full h-auto max-h-[82vh] object-contain block"
                style={{
                  borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 14),
                }}
              />
              <span className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 bg-black/70 text-white text-[11px] font-extrabold px-2.5 py-1 rounded-lg opacity-90 group-hover:opacity-100 transition-opacity">
                <Maximize2 size={12} />
                <span>
                  {index + 1} / {article.images!.length} · {t("fullImageHint")}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div
          className="h-[170px] mt-5 p-5 relative overflow-hidden"
          style={{
            backgroundColor: accentSoftColor,
            borderRadius: theme.borderRadius,
          }}
        >
          <div
            className="absolute start-0 top-0 bottom-0"
            style={{ width: theme.accentRailWidth + 2, backgroundColor: accentColor }}
          />
          <div
            className="text-[50px] leading-[53px] font-black tracking-tighter ps-1"
            style={{ color: accentColor }}
          >
            {article.coverIndex}
          </div>
          <div
            className="text-[11px] font-black tracking-[1.6px] mt-1.5 ps-1"
            style={{ color: accentColor }}
          >
            {topicLabel.toUpperCase()}
          </div>
          <ArrowUp
            size={32}
            style={{ color: accentColor }}
            className="absolute bottom-4 end-5"
          />
        </div>
      )}

      {/* Topic Pill */}
      <span
        className="inline-block px-2.5 py-1 mt-5 text-[11px] font-black tracking-wider"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: 1,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
          color: accentColor,
        }}
      >
        {topicLabel}
      </span>

      <h1
        className="text-[28px] sm:text-[32px] leading-[40px] font-black tracking-tight mt-3.5"
        style={{ color: theme.text }}
      >
        {article.title}
      </h1>
      <p className="text-[15.5px] leading-[24px] mt-3" style={{ color: theme.subText }}>
        {article.excerpt}
      </p>

      {/* Author Panel */}
      <div
        className="flex items-center mt-5 py-4 border-t border-b"
        style={{ borderColor: theme.border }}
      >
        <Avatar name={article.author.initials} tone={article.author.tone} size={42} />
        <div className="flex-1 ms-3 min-w-0">
          <div className="text-[13px] font-extrabold" style={{ color: theme.text }}>
            {article.author.name}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: theme.subText }}>
            {article.author.role} · {article.published}
          </div>
        </div>
        <span className="text-[11px] font-extrabold shrink-0" style={{ color: theme.subText }}>
          {article.readMinutes} {t("readMinutes")}
        </span>
      </div>

      {/* Reading Meter */}
      <div className="flex items-center gap-2.5 mt-4">
        <div
          className="flex-1 h-1 rounded-full overflow-hidden"
          style={{ backgroundColor: theme.border }}
        >
          <div
            className="h-full rounded-full"
            style={{ width: isRead ? "100%" : "48%", backgroundColor: accentColor }}
          />
        </div>
        <span className="text-[10.5px] font-bold" style={{ color: theme.subText }}>
          {t("readProgress")}
        </span>
      </div>

      {/* Content Sections */}
      <div className="mt-6">
        {article.sections.map((section, index) => (
          <section key={`${section.heading}-${index}`} className="mb-7">
            <div className="flex items-baseline gap-2.5 mb-3">
              <span
                className="text-[11px] font-black tracking-wider"
                style={{ color: accentColor }}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <h2
                className="text-[19px] font-black tracking-tight"
                style={{ color: theme.text }}
              >
                {section.heading}
              </h2>
            </div>
            {section.paragraphs.map((paragraph, pIdx) => (
              <p
                key={pIdx}
                className="text-[16px] leading-[28px] mb-3.5"
                style={{ color: theme.text }}
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>

      {/* Ending Card */}
      <div
        className="p-[18px] mt-1.5"
        style={{
          backgroundColor: accentSoftColor,
          borderRadius: theme.borderRadius,
        }}
      >
        <Sparkles size={20} style={{ color: accentColor }} />
        <h3 className="text-[14px] font-black mt-2" style={{ color: theme.text }}>
          {t("endingNoteTitle")}
        </h3>
        <p className="text-[12.5px] leading-[19px] mt-1" style={{ color: theme.subText }}>
          {t("endingNoteDesc")}
        </p>
      </div>

      {/* Bottom Actions */}
      <div className="flex items-center gap-2 mt-6">
        <button
          type="button"
          onClick={() => toggleLiked(article.id)}
          className="flex items-center justify-center gap-1.5 min-w-[74px] px-3.5 h-[44px] text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: isLiked ? "#FFF0EF" : theme.cardBg,
            borderColor: isLiked ? "#FFD8D4" : theme.border,
            borderWidth: 1,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius === 0 ? 0 : 14,
            color: isLiked ? "#D85A50" : theme.subText,
          }}
        >
          <Heart size={18} fill={isLiked ? "#E46257" : "none"} />
          <span>{article.likes + (isLiked ? 1 : 0)}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleSaved(article.id)}
          className="flex items-center justify-center gap-1.5 min-w-[84px] px-3.5 h-[44px] text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: isSaved ? theme.accentSoft : theme.cardBg,
            borderColor: isSaved ? theme.accent : theme.border,
            borderWidth: 1,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius === 0 ? 0 : 14,
            color: isSaved ? accentColor : theme.subText,
          }}
        >
          <Bookmark size={18} fill={isSaved ? accentColor : "none"} />
          <span>{isSaved ? t("savedActionLabel") : t("saveActionLabel")}</span>
        </button>

        <button
          type="button"
          onClick={() => markRead(article.id)}
          className="flex-1 flex items-center justify-center gap-1.5 h-[44px] text-[12px] font-black cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: isRead ? "#E8F6EF" : theme.primary,
            color: isRead ? "#197D66" : primaryContrast,
            borderRadius: theme.borderRadius === 0 ? 0 : 14,
          }}
        >
          {isRead ? <CheckCircle2 size={18} /> : <Check size={18} />}
          <span>{isRead ? t("markedReadDone") : t("markReadDone")}</span>
        </button>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowDeleteModal(false)}
        >
          <div
            className="w-full max-w-[340px] p-5 text-center shadow-2xl"
            style={{
              backgroundColor: theme.cardBg,
              borderRadius: theme.borderRadius === 0 ? 0 : 22,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <AlertCircle size={36} className="text-[#E6675B] mx-auto mb-3" />
            <h4 className="text-[18px] font-black" style={{ color: theme.text }}>
              {t("deleteArticleConfirmTitle")}
            </h4>
            <p className="text-[13px] leading-[18px] mt-2 mb-5" style={{ color: theme.subText }}>
              {t("deleteArticleConfirmDesc")}
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2.5 text-[13px] font-bold cursor-pointer"
                style={{
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderStyle: "solid",
                  borderRadius: 12,
                  color: theme.subText,
                }}
              >
                {t("cancelButton")}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="flex-1 py-2.5 text-[13px] font-extrabold bg-[#E6675B] text-white cursor-pointer"
                style={{ borderRadius: 12 }}
              >
                {t("deleteConfirmButton")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ImageLightbox
        images={article.images || []}
        index={lightboxIndex}
        title={article.title}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}
