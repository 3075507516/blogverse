import { Bookmark, Compass, Monitor, PenSquare, RefreshCw, Smartphone, User } from "lucide-react";

import { BrandMark } from "@/components/BlogUI";
import { useBlogStore } from "@/lib/blog-store";
import { getContrastText } from "@/lib/theme-presets";

export type AppTabId = "discover" | "saved" | "write" | "profile";

export function AppHeader({
  activeTab,
  onSelectTab,
}: {
  activeTab: AppTabId;
  onSelectTab: (tab: AppTabId) => void;
}) {
  const {
    siteName,
    theme,
    t,
    syncStatus,
    syncWithCloud,
    layoutMode,
    toggleLayoutMode,
    currentTimeString,
  } = useBlogStore();

  const isDarkTheme = theme.id === "cyber-punk" || theme.id === "midnight-oled";
  const primaryContrast = getContrastText(theme.primary);

  const syncLightColor =
    syncStatus === "success"
      ? "#10B981"
      : syncStatus === "syncing"
        ? "#38BDF8"
        : syncStatus === "error"
          ? "#F43F5E"
          : "#F59E0B";

  const syncLabel =
    syncStatus === "success"
      ? t("syncLightSynced")
      : syncStatus === "syncing"
        ? t("syncLightSyncing")
        : syncStatus === "error"
          ? t("syncLightError")
          : t("syncLightLocal");

  const tabs: { id: AppTabId; label: string; icon: typeof Compass }[] = [
    { id: "discover", label: t("tabDiscover"), icon: Compass },
    { id: "saved", label: t("tabSaved"), icon: Bookmark },
    { id: "write", label: t("tabWrite"), icon: PenSquare },
    { id: "profile", label: t("tabProfile"), icon: User },
  ];

  return (
    <header
      className="sticky top-0 z-30 border-b transition-colors"
      style={{
        backgroundColor: isDarkTheme ? "rgba(11, 16, 27, 0.90)" : "rgba(255, 255, 255, 0.88)",
        backdropFilter: "blur(14px)",
        borderColor: theme.border,
      }}
    >
      <div
        className={`mx-auto px-4 py-2.5 flex items-center justify-between gap-2 ${
          layoutMode === "mobile" ? "max-w-[480px]" : "max-w-[1160px]"
        }`}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab("discover")}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-start"
        >
          <BrandMark compact />
          <div className="min-w-0">
            <div
              className="text-[15px] font-black tracking-tight truncate leading-tight"
              style={{ color: theme.primary }}
            >
              {siteName}
            </div>
            <div
              className="text-[9px] font-extrabold tracking-wider truncate opacity-80"
              style={{ color: theme.subText }}
            >
              {t("headerEditedDaily")}
            </div>
          </div>
        </button>

        {/* Inline Nav Tabs (Desktop mode) */}
        {layoutMode === "desktop" ? (
          <nav aria-label="Desktop navigation" className="hidden md:flex items-center gap-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-extrabold cursor-pointer transition-all active:scale-95"
                  style={{
                    backgroundColor: active ? theme.primary : "transparent",
                    color: active ? primaryContrast : theme.subText,
                    borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
                  }}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        ) : null}

        {/* Status Light + Layout Mode Toggle + Clock */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Header Sync Status Indicator Light */}
          <button
            type="button"
            onClick={() => void syncWithCloud()}
            title={syncLabel}
            aria-label={syncLabel}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer transition-transform active:scale-95"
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
              className={`w-2 h-2 rounded-full shrink-0 ${syncStatus === "syncing" ? "animate-ping" : ""}`}
              style={{
                backgroundColor: syncLightColor,
                boxShadow: `0 0 8px ${syncLightColor}`,
              }}
            />
            <span className="hidden sm:inline">{syncLabel}</span>
            <RefreshCw
              size={11}
              className={syncStatus === "syncing" ? "animate-spin opacity-80" : "opacity-60"}
            />
          </button>

          {/* 1-Click Mobile / Desktop Layout Switcher */}
          <button
            type="button"
            onClick={toggleLayoutMode}
            title={layoutMode === "mobile" ? t("switchToDesktop") : t("switchToMobile")}
            aria-label={layoutMode === "mobile" ? t("switchToDesktop") : t("switchToMobile")}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: theme.accentSoft,
              borderColor: theme.accent,
              borderWidth: 1,
              borderStyle: "solid",
              borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
              color: theme.accent,
            }}
          >
            {layoutMode === "mobile" ? <Smartphone size={14} /> : <Monitor size={14} />}
            <span>{layoutMode === "mobile" ? t("layoutMobile") : t("layoutDesktop")}</span>
          </button>

          {/* Compact Clock on Desktop */}
          {layoutMode === "desktop" ? (
            <div
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-extrabold tabular-nums"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
                color: theme.text,
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: theme.accent }}
              />
              <span>{currentTimeString}</span>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
