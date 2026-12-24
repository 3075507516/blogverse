import { ArrowRight, Flame, Search, XCircle } from "lucide-react";
import { useMemo, useState } from "react";

import { ArticleCard, Avatar, TOPIC_LABEL_KEYS, TopicPill } from "@/components/BlogUI";
import { topics, type Topic } from "@/lib/blog-data";
import { useBlogStore } from "@/lib/blog-store";
import { getContrastText } from "@/lib/theme-presets";

export function DiscoverPage({ onOpenArticle }: { onOpenArticle: (id: string) => void }) {
  const [selectedTopic, setSelectedTopic] = useState<Topic>("全部");
  const [query, setQuery] = useState("");
  const {
    articles,
    readIds,
    theme,
    currentTimeString,
    currentDateString,
    displayAuthorName,
    layoutMode,
    t,
  } = useBlogStore();

  const filteredArticles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return articles.filter((article) => {
      const matchesTopic = selectedTopic === "全部" || article.topic === selectedTopic;
      const matchesQuery =
        !normalized ||
        `${article.title}${article.excerpt}${article.author.name}${article.topic}`
          .toLowerCase()
          .includes(normalized);
      return matchesTopic && matchesQuery;
    });
  }, [articles, query, selectedTopic]);

  const featured = articles[0];
  const primaryContrast = getContrastText(theme.primary);
  const isLightPrimary = primaryContrast !== "#FFFFFF";
  const isDesktop = layoutMode === "desktop";

  return (
    <div className="px-4 sm:px-5 pt-4 pb-8">
      {/* Intro & Streak */}
      <section className="flex items-center justify-between gap-3 mt-1">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2.5 mb-1.5">
            <p className="text-[11px] tracking-wider font-extrabold" style={{ color: theme.subText }}>
              {currentDateString}
            </p>
            {layoutMode === "mobile" ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums"
                style={{
                  backgroundColor: theme.cardBg,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderStyle: theme.borderStyle || "solid",
                  borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
                  color: theme.text,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full animate-pulse"
                  style={{ backgroundColor: theme.accent }}
                />
                {currentTimeString}
              </span>
            ) : null}
          </div>
          <h2
            className="text-[26px] sm:text-[28px] leading-[34px] font-black tracking-tight"
            style={{ color: theme.text }}
          >
            {t("greetingMorning").replace(t("authorPenName"), displayAuthorName)}
          </h2>
          <p className="text-[13px] mt-1.5" style={{ color: theme.subText }}>
            {t("discoverSubtitle")}
          </p>
        </div>

        <div
          className="w-[92px] py-2.5 px-2 flex flex-col items-center shrink-0 text-center"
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
          <Flame size={19} className="text-[#F77852]" fill="#F77852" />
          <span className="text-[18px] font-black mt-0.5" style={{ color: theme.text }}>
            12
          </span>
          <span className="text-[9.5px] font-bold mt-0.5 leading-tight" style={{ color: theme.subText }}>
            {t("streakDaysLabel")}
          </span>
        </div>
      </section>

      {/* Search Bar */}
      <div
        className={`flex items-center gap-2.5 mt-5 px-3.5 ${
          layoutMode === "mobile" ? "h-12" : "h-11 max-w-2xl"
        }`}
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: theme.borderWidth,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 16),
          boxShadow: theme.surfaceStyle === "brutalist" ? "3px 3px 0 #000" : undefined,
        }}
      >
        <Search size={19} style={{ color: theme.subText }} className="shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="flex-1 bg-transparent outline-none text-[14px] h-full placeholder:opacity-60"
          style={{ color: theme.text }}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t("clearSearch")}
            className="p-1.5 cursor-pointer"
          >
            <XCircle size={17} className="text-[#A9B1C0]" />
          </button>
        ) : null}
      </div>

      {/* Continue Reading */}
      {featured ? (
        <section>
          <div className="flex items-center justify-between mt-6 mb-3">
            <h3 className="text-[18px] font-black tracking-tight" style={{ color: theme.text }}>
              {t("continueReading")}
            </h3>
            <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
              {readIds.length + 1} {t("readingCountSuffix")}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenArticle(featured.id)}
            aria-label={`${t("continueReading")}: ${featured.title}`}
            className="w-full text-start min-h-[144px] p-[18px] relative overflow-hidden cursor-pointer transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: theme.primary,
              borderRadius: theme.borderRadius,
              borderColor: theme.surfaceStyle === "brutalist" ? "#000" : theme.border,
              borderWidth: theme.surfaceStyle === "brutalist" ? 2 : 0,
              borderStyle: "solid",
              boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
            }}
          >
            <div
              className="absolute -end-5 -top-11 h-[170px] w-[170px] rounded-full opacity-30 pointer-events-none"
              style={{ backgroundColor: theme.accent }}
            />
            <div className="relative z-10">
              <span
                className="text-[10px] font-black tracking-[1px]"
                style={{ color: isLightPrimary ? theme.accent : "#AAB9FF" }}
              >
                {t("lastReadProgress")}
              </span>
              <h4
                className="text-[19px] leading-[26px] font-black max-w-[85%] mt-2 tracking-tight"
                style={{ color: primaryContrast }}
              >
                {featured.title}
              </h4>
              <div className="flex items-center justify-between mt-3.5 pb-1">
                <div className="flex items-center gap-2">
                  <Avatar name={featured.author.initials} tone={featured.author.tone} size={24} />
                  <span
                    className="text-[12px] font-bold"
                    style={{ color: isLightPrimary ? "#334155" : "#DCE4FF" }}
                  >
                    {featured.author.name}
                  </span>
                </div>
                <ArrowRight
                  size={19}
                  style={{ color: primaryContrast }}
                  className="rtl:rotate-180"
                />
              </div>
            </div>

            <div
              className="absolute start-[18px] end-[18px] bottom-[11px] h-[3px] rounded-full"
              style={{
                backgroundColor: isLightPrimary ? "rgba(0,0,0,0.15)" : "rgba(255,255,255,0.25)",
              }}
            >
              <div
                className="h-[3px] rounded-full"
                style={{ width: "42%", backgroundColor: theme.accent }}
              />
            </div>
          </button>
        </section>
      ) : null}

      {/* Topics */}
      <section>
        <div className="flex items-center justify-between mt-6 mb-2.5">
          <h3 className="text-[18px] font-black tracking-tight" style={{ color: theme.text }}>
            {t("exploreByTopic")}
          </h3>
          <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
            {t("curatedCountPrefix")} {articles.length} {t("articlesUnit")}
          </span>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {topics.map((topic) => (
            <TopicPill
              key={topic}
              topic={topic}
              selected={topic === selectedTopic}
              onClick={() => setSelectedTopic(topic)}
            />
          ))}
        </div>
      </section>

      {/* Articles Grid / List */}
      <section>
        <div className="flex items-center justify-between mt-6 mb-3">
          <h3 className="text-[18px] font-black tracking-tight" style={{ color: theme.text }}>
            {query
              ? t("searchResults")
              : selectedTopic === "全部"
                ? t("latestCollection")
                : `${t(TOPIC_LABEL_KEYS[selectedTopic])} · ${t("topicArticlesSuffix")}`}
          </h3>
          <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
            {filteredArticles.length} {t("articlesUnit")}
          </span>
        </div>

        {filteredArticles.length ? (
          <div className={isDesktop ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "flex flex-col gap-3.5"}>
            {filteredArticles.map((article) => (
              <ArticleCard
                key={article.id}
                article={article}
                showProgress={article.id === featured?.id}
                onOpen={onOpenArticle}
              />
            ))}
          </div>
        ) : (
          <div
            className="flex flex-col items-center py-9 px-4 text-center"
            style={{
              backgroundColor: theme.cardBg,
              borderColor: theme.border,
              borderWidth: theme.borderWidth,
              borderStyle: theme.borderStyle || "solid",
              borderRadius: theme.borderRadius,
              boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
            }}
          >
            <Search size={28} style={{ color: theme.subText }} />
            <p className="font-extrabold text-[15px] mt-2.5" style={{ color: theme.text }}>
              {t("emptyArticlesTitle")}
            </p>
            <p className="text-[12px] mt-1.5" style={{ color: theme.subText }}>
              {t("emptyArticles")}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
