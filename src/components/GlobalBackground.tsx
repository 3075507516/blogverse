import type { ReactNode } from "react";
import { useBlogStore } from "@/lib/blog-store";

export function GlobalBackgroundContainer({ children }: { children: ReactNode }) {
  const { customBackground, theme, isRtl, language } = useBlogStore();

  const fontClass =
    theme.fontDesign === "serif"
      ? "font-design-serif"
      : theme.fontDesign === "mono"
        ? "font-design-mono"
        : "font-design-sans";

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      lang={language}
      className={`min-h-screen w-full relative transition-colors duration-300 ${fontClass}`}
      style={{
        backgroundColor: theme.background,
        color: theme.text,
      }}
    >
      {/* Structural theme ambient backdrops */}
      {!customBackground && theme.surfaceStyle === "neon" ? (
        <div
          className="fixed inset-0 pointer-events-none opacity-25"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(0,240,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,240,255,0.14) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />
      ) : null}

      {!customBackground && theme.surfaceStyle === "aurora" ? (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 15% 15%, rgba(139,92,246,0.20), transparent 45%), radial-gradient(circle at 85% 25%, rgba(236,72,153,0.16), transparent 45%), radial-gradient(circle at 50% 85%, rgba(56,189,248,0.16), transparent 50%)",
          }}
        />
      ) : null}

      {!customBackground && theme.surfaceStyle === "glass" ? (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(91,132,132,0.18), transparent 48%), radial-gradient(circle at 80% 75%, rgba(148,163,184,0.20), transparent 52%)",
          }}
        />
      ) : null}

      {customBackground ? (
        <>
          <div
            className="fixed inset-0 bg-cover bg-center bg-no-repeat pointer-events-none"
            style={{
              backgroundImage: `url("${customBackground.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "")}")`,
            }}
          />
          <div
            className="fixed inset-0 pointer-events-none"
            style={{ backgroundColor: theme.background, opacity: 0.86 }}
          />
        </>
      ) : null}
      <div className="relative z-10 min-h-screen flex flex-col">{children}</div>
    </div>
  );
}
