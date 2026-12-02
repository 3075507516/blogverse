import { Bookmark } from "lucide-react";

import { ArticleCard } from "@/components/BlogUI";
import { useBlogStore } from "@/lib/blog-store";

export function SavedPage({
  onOpenArticle,
  onGoDiscover,
}: {
  onOpenArticle: (id: string) => void;
  onGoDiscover: () => void;
}) {
  const { savedIds, articles, theme, layoutMode, t } = useBlogStore();
  const savedArticles = articles.filter((article) => savedIds.includes(article.id));
  const isDesktop = layoutMode === "desktop";

  return (
    <div className="px-4 sm:px-5 pt-4 pb-8">
      <div>
        <p className="text-[10px] font-black tracking-[1.1px]" style={{ color: theme.subText }}>
          {t("savedHeaderEyebrow")}
        </p>
        <h1 className="text-[28px] sm:text-[30px] font-black tracking-tight mt-1" style={{ color: theme.text }}>
          {t("savedTitle")}
        </h1>
      </div>

      <div
        className="mt-4 flex items-center gap-3.5 p-4"
        style={{
          backgroundColor: theme.accentSoft,
          borderColor: theme.surfaceStyle === "brutalist" ? "#000" : theme.border,
          borderWidth: theme.surfaceStyle === "brutalist" ? 2 : 1,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius,
        }}
      >
        <div
          className="w-10 h-10 flex items-center justify-center shrink-0"
          style={{
            backgroundColor: theme.cardBg,
            borderRadius: theme.borderRadius === 0 ? 0 : 12,
          }}
        >
          <Bookmark size={19} fill={theme.accent} style={{ color: theme.accent }} />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="font-extrabold text-[14px]" style={{ color: theme.text }}>
            {t("savedSubtitle")}
          </h2>
          <p className="text-[12px] leading-[18px] mt-0.5" style={{ color: theme.subText }}>
            {t("savedSummaryPrefix")} {savedArticles.length} {t("savedSummarySuffix")}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between mt-6 mb-3">
        <h3 className="text-[17px] font-black" style={{ color: theme.text }}>
          {t("savedListHeading")}
        </h3>
        <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
          {savedArticles.length} {t("articlesUnit")}
        </span>
      </div>

      {savedArticles.length ? (
        <div className={isDesktop ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "flex flex-col gap-3.5"}>
          {savedArticles.map((article) => (
            <ArticleCard key={article.id} article={article} onOpen={onOpenArticle} />
          ))}
        </div>
      ) : (
        <div
          className="px-6 py-10 flex flex-col items-center text-center"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.border,
            borderWidth: theme.borderWidth,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius,
            boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
          }}
        >
          <div
            className="w-14 h-14 flex items-center justify-center"
            style={{
              backgroundColor: theme.accentSoft,
              borderRadius: theme.borderRadius === 0 ? 0 : 18,
            }}
          >
            <Bookmark size={28} style={{ color: theme.subText }} />
          </div>
          <p className="text-[16px] font-extrabold mt-3" style={{ color: theme.text }}>
            {t("savedEmptyTitle")}
          </p>
          <p className="text-[12px] leading-[18px] mt-1.5 max-w-xs" style={{ color: theme.subText }}>
            {t("savedEmptyDesc")}
          </p>
          <button
            type="button"
            onClick={onGoDiscover}
            className="mt-4 px-5 py-2.5 text-[12.5px] font-extrabold cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: theme.accentSoft,
              color: theme.accent,
              borderRadius: theme.borderRadius === 0 ? 0 : 12,
            }}
          >
            {t("goDiscover")}
          </button>
        </div>
      )}
    </div>
  );
}
