import { Bookmark, Compass, PenSquare, User } from "lucide-react";
import { useEffect, useState } from "react";

import { AppHeader, type AppTabId } from "@/components/AppHeader";
import { GlobalBackgroundContainer } from "@/components/GlobalBackground";
import { BlogProvider, useBlogStore } from "@/lib/blog-store";
import { ArticlePage } from "@/pages/ArticlePage";
import { DiscoverPage } from "@/pages/DiscoverPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { SavedPage } from "@/pages/SavedPage";
import { WritePage } from "@/pages/WritePage";

interface RouteState {
  view: "tab" | "article";
  tab: AppTabId;
  articleId?: string;
  editId?: string;
}

const APP_BASE = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

function stripAppBase(pathname: string): string {
  if (APP_BASE && pathname.startsWith(APP_BASE)) {
    const rest = pathname.slice(APP_BASE.length);
    return rest.startsWith("/") ? rest : `/${rest}`;
  }
  return pathname || "/";
}

function withAppBase(routePath: string): string {
  if (!APP_BASE) return routePath;
  return `${APP_BASE}${routePath === "/" ? "/" : routePath}`;
}

function parseRouteFromLocation(): RouteState {
  if (typeof window === "undefined") {
    return { view: "tab", tab: "discover" };
  }
  const path = stripAppBase(window.location.pathname);
  const searchParams = new URLSearchParams(window.location.search);

  if (path.startsWith("/article/")) {
    const id = decodeURIComponent(path.slice("/article/".length));
    if (id) {
      return { view: "article", tab: "discover", articleId: id };
    }
  }
  if (path === "/saved") return { view: "tab", tab: "saved" };
  if (path === "/write") {
    return {
      view: "tab",
      tab: "write",
      editId: searchParams.get("editId") || undefined,
    };
  }
  if (path === "/profile") return { view: "tab", tab: "profile" };
  return { view: "tab", tab: "discover" };
}

function buildUrlForRoute(route: RouteState): string {
  if (route.view === "article" && route.articleId) {
    return withAppBase(`/article/${encodeURIComponent(route.articleId)}`);
  }
  if (route.tab === "saved") return withAppBase("/saved");
  if (route.tab === "write") {
    return withAppBase(
      route.editId ? `/write?editId=${encodeURIComponent(route.editId)}` : "/write",
    );
  }
  if (route.tab === "profile") return withAppBase("/profile");
  return withAppBase("/");
}

function BlogAppShell() {
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const { theme, t, layoutMode } = useBlogStore();

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = (next: RouteState, replace = false) => {
    setRoute(next);
    const url = buildUrlForRoute(next);
    if (replace) {
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openArticle = (id: string) => {
    navigate({ view: "article", tab: route.tab, articleId: id });
  };

  const switchTab = (tab: AppTabId) => {
    navigate({ view: "tab", tab });
  };

  const handleBackFromArticle = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate({ view: "tab", tab: "discover" }, true);
    }
  };

  const tabs: { id: AppTabId; label: string; icon: typeof Compass }[] = [
    { id: "discover", label: t("tabDiscover"), icon: Compass },
    { id: "saved", label: t("tabSaved"), icon: Bookmark },
    { id: "write", label: t("tabWrite"), icon: PenSquare },
    { id: "profile", label: t("tabProfile"), icon: User },
  ];

  const isDarkTheme = theme.id === "cyber-punk" || theme.id === "midnight-oled";
  const tabBarBg = isDarkTheme ? theme.cardBg : "#FEFEFF";
  const activeColor = isDarkTheme ? theme.accent : theme.primary;
  const inactiveColor = isDarkTheme ? theme.subText : "#9AA4B6";
  const isMobileMode = layoutMode === "mobile";

  return (
    <GlobalBackgroundContainer>
      <AppHeader activeTab={route.tab} onSelectTab={switchTab} />

      <div
        className={`w-full mx-auto flex-1 flex flex-col transition-all duration-200 ${
          isMobileMode ? "max-w-[480px]" : "max-w-[1160px]"
        }`}
      >
        <main className={`flex-1 ${isMobileMode ? "pb-24" : "pb-10"}`}>
          {route.view === "article" && route.articleId ? (
            <ArticlePage
              articleId={route.articleId}
              onBack={handleBackFromArticle}
              onEdit={(id) => navigate({ view: "tab", tab: "write", editId: id })}
              onDeleted={() => navigate({ view: "tab", tab: "discover" }, true)}
            />
          ) : route.tab === "saved" ? (
            <SavedPage
              onOpenArticle={openArticle}
              onGoDiscover={() => switchTab("discover")}
            />
          ) : route.tab === "write" ? (
            <WritePage
              editId={route.editId}
              onNavigateArticle={(id) =>
                navigate({ view: "article", tab: "discover", articleId: id }, true)
              }
            />
          ) : route.tab === "profile" ? (
            <ProfilePage />
          ) : (
            <DiscoverPage onOpenArticle={openArticle} />
          )}
        </main>

        {/* Bottom Tab Bar: always shown in Mobile mode, or on narrow <md screens in Desktop mode */}
        {route.view === "tab" ? (
          <nav
            aria-label="Primary navigation"
            className={`fixed bottom-0 left-0 right-0 z-30 border-t ${
              isMobileMode ? "" : "md:hidden"
            }`}
            style={{
              backgroundColor: tabBarBg,
              borderColor: isDarkTheme ? theme.border : "#E8EBF2",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            <div className="max-w-[480px] mx-auto flex items-center justify-around h-[66px] px-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = route.tab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchTab(tab.id)}
                    className="flex-1 flex flex-col items-center justify-center py-2 cursor-pointer transition-transform active:scale-95"
                    style={{ color: active ? activeColor : inactiveColor }}
                  >
                    <Icon size={23} strokeWidth={active ? 2.4 : 1.9} />
                    <span className="text-[11px] font-bold mt-1">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        ) : null}
      </div>
    </GlobalBackgroundContainer>
  );
}

export function App() {
  return (
    <BlogProvider>
      <BlogAppShell />
    </BlogProvider>
  );
}
export default App;
