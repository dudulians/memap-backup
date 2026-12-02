import { Component, ErrorInfo, ReactNode } from "react";
import * as Sentry from "@sentry/capacitor";

interface Props {
  children: ReactNode;
  /** "screen": the last resort around the whole app. "section": one tab's content, so the tab bar stays usable. */
  variant?: "screen" | "section";
  /** where it broke, for the crash report ("cards", "patterns"…) */
  area?: string;
  /** a new value clears the error (the tab she switched to) */
  resetKey?: string;
}

interface State {
  error: Error | null;
}

/**
 * Error boundary. Without one, a render crash unmounts the whole React root
 * and the user sees only the body gradient.
 *
 * Dec 2 2026 (a tester's crash on Today: "Reload" did nothing and only
 * "Reset data" got her out, deleting everything): no button that deletes
 * her data here, ever. Her answers stay on the phone; a crash is ours to fix.
 *  - Every caught crash goes to Sentry (a boundary swallows the error, so
 *    Sentry's own handlers never saw these before).
 *  - Each tab has its own "section" boundary (pages/Index.tsx): the tab bar
 *    keeps working, another tab opens, "Try again" draws the tab again.
 *  - The "screen" boundary around the app offers only "Open again".
 *
 * Localised from memap_language directly: i18n itself might have crashed.
 */
const getLang = (): "ru" | "en" => {
  try {
    const v = localStorage.getItem("memap_language");
    if (v && v.toLowerCase().startsWith("ru")) return "ru";
  } catch {
    /* ignore */
  }
  return "en";
};

const COPY = {
  ru: {
    title: "Этот экран не открылся",
    titleScreen: "Что-то пошло не так",
    body: "Твои ответы на месте. Отчёт об ошибке уйдёт нам, мы её исправим.",
    retry: "Попробовать ещё раз",
    reopen: "Открыть заново",
    other: "Другие вкладки внизу работают.",
  },
  en: {
    title: "This screen didn't open",
    titleScreen: "Something went wrong",
    body: "Your answers are safe. A report about the error goes to us, and we'll fix it.",
    retry: "Try again",
    reopen: "Open again",
    other: "The other tabs below still work.",
  },
} as const;

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error("[ErrorBoundary] render crash:", error, info?.componentStack);
    try {
      Sentry.captureException(error, {
        tags: { boundary: this.props.variant ?? "screen", area: this.props.area ?? "app" },
        contexts: { react: { componentStack: info?.componentStack ?? "" } },
      });
    } catch {
      /* reporting must never crash the fallback */
    }
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  private retry = () => this.setState({ error: null });

  private reopen = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const t = COPY[getLang()];
    const section = this.props.variant === "section";
    const isDev = import.meta.env.DEV;

    return (
      <div
        role="alert"
        style={{
          minHeight: section ? "60vh" : "100vh",
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          fontFamily: "system-ui, sans-serif",
          color: "#1a1a1a",
          background: section ? "transparent" : "#fbf8f2",
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{section ? t.title : t.titleScreen}</h1>
        <p style={{ fontSize: 16, color: "#555", maxWidth: 420, margin: 0, lineHeight: 1.45 }}>
          {t.body}
          {section ? <><br />{t.other}</> : null}
        </p>
        <button
          type="button"
          onClick={section ? this.retry : this.reopen}
          style={{
            marginTop: 12,
            padding: "12px 22px",
            borderRadius: 14,
            border: "none",
            background: "#2f9e8f",
            color: "#fff",
            cursor: "pointer",
            fontSize: 16,
            fontWeight: 700,
          }}
        >
          {section ? t.retry : t.reopen}
        </button>
        {isDev && (
          <pre style={{ marginTop: 16, maxWidth: 560, width: "100%", padding: 12, background: "#f3f0e8", borderRadius: 8, fontSize: 11, textAlign: "left", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
            {String(error.message)}
          </pre>
        )}
      </div>
    );
  }
}
