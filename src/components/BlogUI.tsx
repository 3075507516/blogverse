import { ArrowUp, Bookmark } from "lucide-react";
import type { Article, Topic } from "@/lib/blog-data";
import { useBlogStore } from "@/lib/blog-store";
import { getContrastText } from "@/lib/theme-presets";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  const { userAvatar, siteName, theme } = useBlogStore();
  const sizeClass = compact ? "w-8 h-8" : "w-10 h-10";

  const defaultIcon = `${import.meta.env.BASE_URL}icon.png`;

  return (
    <img
      src={userAvatar || defaultIcon}
      alt={siteName}
      className={`${sizeClass} object-cover shrink-0`}
      style={{
        borderRadius: theme.borderRadius === 0 ? 0 : compact ? 10 : 13,
      }}
    />
  );
}

export function Avatar({ name, tone, size = 34 }: { name: string; tone: string; size?: number }) {
  const { theme } = useBlogStore();
  return (
    <div
      className="flex items-center justify-center shrink-0 font-extrabold"
      style={{
        backgroundColor: tone,
        width: size,
        height: size,
        borderRadius: theme.borderRadius === 0 ? 0 : size / 2,
        fontSize: size * 0.42,
        color: theme.id === "cyber-punk" || theme.id === "midnight-oled" ? "#18233F" : theme.text,
      }}
    >
      {name}
    </div>
  );
}

export const TOPIC_LABEL_KEYS: Record<Topic, string> = {
  全部: "topicAll",
  工作: "topicWork",
  生活: "topicLife",
  科技: "topicTech",
  设计: "topicDesign",
};

export function TopicPill({
  topic,
  selected,
  onClick,
}: {
  topic: Topic;
  selected: boolean;
  onClick: () => void;
}) {
  const { theme, t, layoutMode } = useBlogStore();
  const label = t(TOPIC_LABEL_KEYS[topic]) || topic;
  const isMobile = layoutMode === "mobile";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`${
        isMobile ? "px-4 py-2.5 min-h-[40px]" : "px-4 py-2"
      } text-[13px] font-bold shrink-0 cursor-pointer transition-transform active:scale-95`}
      style={{
        backgroundColor: selected ? theme.primary : theme.cardBg,
        borderColor: selected ? theme.primary : theme.border,
        borderWidth: theme.borderWidth,
        borderStyle: theme.borderStyle || "solid",
        borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
        color: selected ? getContrastText(theme.primary) : theme.subText,
        boxShadow:
          selected && theme.surfaceStyle === "brutalist" ? "2px 2px 0px #000000" : "none",
      }}
    >
      {label}
    </button>
  );
}

export function ArticleCard({
  article,
  showProgress = false,
  onOpen,
}: {
  article: Article;
  showProgress?: boolean;
  onOpen: (id: string) => void;
}) {
  const { savedIds, toggleSaved, readIds, theme, t, layoutMode } = useBlogStore();
  const isSaved = savedIds.includes(article.id);
  const isRead = readIds.includes(article.id);
  const hasCustomImages = Boolean(article.images && article.images.length > 0);
  const accentColor = article.accent || theme.accent;
  const accentSoftColor = article.accentSoft || theme.accentSoft;
  const topicLabel = t(TOPIC_LABEL_KEYS[article.topic]) || article.topic;

  return (
    <article
      className="relative p-3.5 transition-transform hover:-translate-y-0.5 flex flex-col justify-between"
      style={{
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
        borderWidth: theme.borderWidth,
        borderStyle: theme.borderStyle || "solid",
        borderRadius: theme.borderRadius,
        boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        backdropFilter: theme.backdropBlur ? "blur(14px)" : undefined,
      }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(article.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen(article.id);
          }
        }}
        aria-label={article.title}
        className={
          hasCustomImages
            ? "flex flex-col gap-3 cursor-pointer text-start"
            : "flex cursor-pointer text-start"
        }
      >
        {hasCustomImages ? (
          <div
            className="w-full relative overflow-hidden flex items-center justify-center p-1"
            style={{
              backgroundColor: accentSoftColor,
              borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 15),
            }}
          >
            <div
              className="absolute start-0 top-0 bottom-0 z-10"
              style={{ width: theme.accentRailWidth, backgroundColor: accentColor }}
            />
            <img
              src={article.images![0]}
              alt={article.title}
              className="w-full h-auto max-h-[340px] object-contain block"
              style={{
                borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 12),
              }}
            />
            <div className="absolute bottom-2.5 end-2.5 bg-black/70 px-2 py-0.5 rounded-md z-10">
              <span className="text-white text-[10px] font-extrabold">
                {article.images!.length > 1
                  ? `${article.images!.length} ${t("imageTagMultiple")}`
                  : t("imageTagSingle")}
              </span>
            </div>
          </div>
        ) : (
          <div
            className="w-24 min-h-[156px] p-3 relative overflow-hidden flex flex-col justify-between shrink-0"
            style={{
              backgroundColor: accentSoftColor,
              borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 15),
            }}
          >
            <div
              className="absolute start-0 top-0 bottom-0"
              style={{ width: theme.accentRailWidth, backgroundColor: accentColor }}
            />
            <div className="flex flex-col gap-1 ps-1">
              <span
                className="text-[24px] leading-[28px] font-black tracking-tight"
                style={{ color: accentColor }}
              >
                {article.coverIndex}
              </span>
              <span className="text-[11px] font-extrabold" style={{ color: accentColor }}>
                {topicLabel}
              </span>
            </div>
            <ArrowUp size={20} style={{ color: accentColor }} className="self-end" />
          </div>
        )}

        <div
          className={`flex-1 flex flex-col justify-between min-w-0 pe-8 ${
            hasCustomImages ? "ps-0.5" : "ps-3.5"
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-1">
              <span
                className="text-[11px] font-extrabold tracking-wider"
                style={{ color: accentColor }}
              >
                {topicLabel}
              </span>
              {isRead ? (
                <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
                  {t("alreadyReadBadge")}
                </span>
              ) : null}
            </div>
            <h3
              className="text-[16px] leading-[22px] font-extrabold tracking-tight line-clamp-2"
              style={{ color: theme.text }}
            >
              {article.title}
            </h3>
            <p
              className="text-[12.5px] leading-[19px] mt-1.5 line-clamp-2"
              style={{ color: theme.subText }}
            >
              {article.excerpt}
            </p>
          </div>

          <div className="mt-3">
            <div className="flex items-center gap-2">
              <Avatar name={article.author.initials} tone={article.author.tone} size={28} />
              <div className="min-w-0">
                <div className="text-[12px] font-bold truncate" style={{ color: theme.text }}>
                  {article.author.name}
                </div>
                <div className="text-[10.5px] mt-0.5" style={{ color: theme.subText }}>
                  {article.published} · {article.readMinutes} {t("readMinutes")}
                </div>
              </div>
            </div>

            {showProgress ? (
              <div className="mt-2.5 flex flex-col gap-1">
                <div
                  className="h-1 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: theme.border }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: "42%", backgroundColor: accentColor }}
                  />
                </div>
                <span className="text-[10.5px] font-semibold" style={{ color: theme.subText }}>
                  {t("readProgress")} 42%
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label={isSaved ? t("savedActionLabel") : t("saveActionLabel")}
        onClick={(e) => {
          e.stopPropagation();
          toggleSaved(article.id);
        }}
        className={`absolute end-3 bottom-3.5 ${
          layoutMode === "mobile" ? "p-2.5" : "p-1.5"
        } rounded-lg cursor-pointer transition-transform active:scale-90`}
      >
        <Bookmark
          size={20}
          fill={isSaved ? accentColor : "none"}
          style={{ color: isSaved ? accentColor : theme.subText }}
        />
      </button>
    </article>
  );
}
