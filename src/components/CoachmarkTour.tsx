import { useState, useEffect, useLayoutEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { viewW } from "@/lib/sideSafe";

const COACHMARK_SEEN_KEY = "memap_coachmark_seen";

/**
 * Helper for any caller that wants to gate a separate mini-tour on its
 * own localStorage flag (e.g. the Patterns sub-tab explainer that fires
 * the first time a user opens the Patterns tab — see Index.tsx). The
 * default tour uses COACHMARK_SEEN_KEY; secondary tours pass their own.
 */
export const hasSeenTourKey = (key: string): boolean => {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
};

export const resetTourKey = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
};

/**
 * One step of the coachmark tour. Highlights a real UI element on the
 * page and shows a small bubble explaining what it does.
 *
 *  - `targetSelector` is a CSS selector for the element to highlight.
 *    If multiple match, the first visible one wins.
 *  - `titleKey`/`bodyKey` are i18n keys.
 *  - `placement` controls where the bubble sits relative to the target.
 *  - `padding` is extra px around the spotlight rectangle.
 *  - `shape` — "rect" follows the element bounds, "circle" forces a
 *    circular spotlight (good for round icons / FABs).
 *  - `requireTab` (optional): if set, the host should switch to that
 *    tab before this step runs (Cards / Patterns) so the target exists.
 */
export interface CoachmarkStep {
  id: string;
  targetSelector: string;
  titleKey: string;
  bodyKey: string;
  placement?: "top" | "bottom";
  padding?: number;
  shape?: "rect" | "circle";
  requireTab?: "cards" | "patterns";
  /**
   * When the step lives inside a Patterns sub-tab, set this so the
   * tour switches Patterns to the right section before measuring.
   * The host listens for this on `memap-patterns-section` and updates
   * its inner Tabs state.
   */
  requirePatternsSection?: "overview" | "signals" | "trends" | "links";
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CoachmarkTourProps {
  open: boolean;
  steps: CoachmarkStep[];
  onClose: () => void;
  /**
   * Called when a step needs a specific tab active. The host (Index)
   * should switch to that tab — the tour will re-measure once the
   * target appears in the DOM.
   */
  onRequestTab?: (tab: "cards" | "patterns") => void;
  /**
   * Optional localStorage flag this tour writes on completion. Lets
   * the component be reused for multiple independent mini-tours
   * (default = the main coachmark; Patterns tour, Add-tracker tour
   * etc. each pass their own key). Defaults to COACHMARK_SEEN_KEY.
   */
  seenKey?: string;
}

/**
 * Locate a target element. Returns null if not in the DOM yet (host
 * may still be switching tabs / mounting things).
 */
const findTarget = (selector: string): HTMLElement | null => {
  if (typeof document === "undefined") return null;
  const els = document.querySelectorAll<HTMLElement>(selector);
  for (const el of Array.from(els)) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
};

const measure = (el: HTMLElement, padding: number): Rect => {
  const r = el.getBoundingClientRect();
  return {
    top: r.top - padding,
    left: r.left - padding,
    width: r.width + padding * 2,
    height: r.height + padding * 2,
  };
};

export const CoachmarkTour = ({
  open,
  steps,
  onClose,
  onRequestTab,
  seenKey = COACHMARK_SEEN_KEY,
}: CoachmarkTourProps) => {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [isMissing, setIsMissing] = useState(false);

  const step = steps[stepIndex];

  // Reset when the tour opens fresh
  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  // Ask host to switch tabs if the current step needs it.
  useEffect(() => {
    if (!open || !step?.requireTab) return;
    onRequestTab?.(step.requireTab);
  }, [open, step?.requireTab, onRequestTab]);

  // If the step lives in a Patterns sub-section, dispatch a window
  // event the host PatternsTab listens to and updates its inner
  // Tabs state. Then the locator retries until the new content mounts.
  useEffect(() => {
    if (!open || !step?.requirePatternsSection) return;
    window.dispatchEvent(
      new CustomEvent("memap-patterns-section", {
        detail: { section: step.requirePatternsSection },
      })
    );
  }, [open, step?.requirePatternsSection]);

  // Locate the target for the current step. Retry a few times so we
  // catch the case where the host is mid-tab-switch and the element
  // hasn't mounted yet.
  const locate = useCallback(() => {
    if (!step) return;
    const el = findTarget(step.targetSelector);
    if (el) {
      setRect(measure(el, step.padding ?? 8));
      setIsMissing(false);
    } else {
      setIsMissing(true);
    }
  }, [step]);

  useLayoutEffect(() => {
    if (!open || !step) return;
    locate();
    let attempts = 0;
    const interval = setInterval(() => {
      const el = findTarget(step.targetSelector);
      if (el) {
        setRect(measure(el, step.padding ?? 8));
        setIsMissing(false);
        clearInterval(interval);
      } else {
        attempts += 1;
        if (attempts > 12) {
          // ~600ms of retries — give up, the host can't surface this
          // target. Skip the step rather than block the tour.
          clearInterval(interval);
          if (stepIndex < steps.length - 1) setStepIndex((i) => i + 1);
          else handleFinish();
        }
      }
    }, 50);
    return () => clearInterval(interval);
    // We re-run on open / step change; the inner refs read fresh state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIndex, step?.targetSelector]);

  // Re-measure on resize / scroll so the spotlight tracks the element
  useEffect(() => {
    if (!open) return;
    const onChange = () => locate();
    window.addEventListener("resize", onChange);
    window.addEventListener("scroll", onChange, true);
    return () => {
      window.removeEventListener("resize", onChange);
      window.removeEventListener("scroll", onChange, true);
    };
  }, [open, locate]);

  const handleFinish = useCallback(() => {
    try {
      // Honour the caller-provided seenKey so a secondary mini-tour
      // (e.g. Patterns sub-tab explainer) doesn't trample the main
      // coachmark flag — each tour records its own completion under
      // its own key.
      localStorage.setItem(seenKey, "true");
    } catch { /* ignore */ }
    onClose();
  }, [onClose, seenKey]);

  if (!open || !step) return null;

  // Bubble position — auto-flips to whichever side has more room and
  // clamps horizontally + vertically so it never spills off the viewport.
  // Bubble dimensions are best-estimated from the max-w-[300px] design;
  // we use 300x180 as the planning size, then let the actual element
  // shrink as needed.
  // the app's width, not the screen's: on an iPhone Duo the side column is not ours (lib/sideSafe)
  const VW = viewW();
  const VH = window.innerHeight;
  const BUBBLE_W = Math.min(300, VW * 0.88);
  const BUBBLE_H_EST = 180;
  const SAFE_TOP = 16;
  const SAFE_BOTTOM = 16;
  const SAFE_SIDE = 12;

  let bubbleTop: number;
  let bubbleLeft: number;
  let bubbleTransform = "translate(0, 0)";

  if (rect && !isMissing) {
    const desiredPlacement =
      step.placement ?? (rect.top > VH / 2 ? "top" : "bottom");
    // Auto-flip if the chosen side has < estimated bubble height of room.
    const roomTop = rect.top - SAFE_TOP;
    const roomBottom = VH - (rect.top + rect.height) - SAFE_BOTTOM;
    const finalPlacement =
      desiredPlacement === "top"
        ? roomTop >= BUBBLE_H_EST
          ? "top"
          : "bottom"
        : roomBottom >= BUBBLE_H_EST
        ? "bottom"
        : "top";

    bubbleTop =
      finalPlacement === "top"
        ? rect.top - 8 - BUBBLE_H_EST
        : rect.top + rect.height + 8;
    // Clamp vertically so the bubble can't go off-screen even if the
    // target is close to an edge.
    bubbleTop = Math.max(
      SAFE_TOP,
      Math.min(bubbleTop, VH - BUBBLE_H_EST - SAFE_BOTTOM)
    );

    // Center horizontally on the target, then clamp inside the viewport.
    const centerX = rect.left + rect.width / 2;
    bubbleLeft = Math.max(
      SAFE_SIDE + BUBBLE_W / 2,
      Math.min(centerX, VW - SAFE_SIDE - BUBBLE_W / 2)
    );
    bubbleTransform = "translate(-50%, 0)";
  } else {
    // Target not located — center the bubble on screen.
    bubbleTop = VH / 2 - BUBBLE_H_EST / 2;
    bubbleLeft = VW / 2;
    bubbleTransform = "translate(-50%, 0)";
  }

  // Spotlight shape — circle uses border-radius 9999px, rect uses 16px.
  const spotlightRadius =
    step.shape === "circle" && rect
      ? Math.max(rect.width, rect.height) / 2
      : 16;

  return (
    <div
      className="fixed inset-0 z-[200] pointer-events-auto"
      // Tap on the dark backdrop advances; tap on the spotlight target
      // does NOT pass through (we want the user to read first).
      onClick={(e) => {
        // Only advance if click is on the backdrop, not on the bubble.
        const target = e.target as HTMLElement;
        if (target.closest("[data-coachmark-bubble]")) return;
        if (stepIndex < steps.length - 1) setStepIndex((i) => i + 1);
        else handleFinish();
      }}
    >
      {/* Dark backdrop with a transparent hole over the target. We
          render a fixed-position div that covers the screen and uses
          a giant box-shadow on the spotlight to fake the "darkened
          everywhere except here" effect. */}
      {rect && !isMissing && (
        <div
          className="absolute pointer-events-none"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            borderRadius: spotlightRadius,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
            transition: "all 0.25s ease",
          }}
        />
      )}
      {/* Pulsing ring around the spotlight to draw the eye */}
      {rect && !isMissing && (
        <div
          className="absolute pointer-events-none"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            borderRadius: spotlightRadius,
            boxShadow: "0 0 0 4px rgba(255,255,255,0.6), 0 0 0 8px rgba(255,255,255,0.25)",
            animation: "coachmarkPulse 1.6s ease-out infinite",
          }}
        />
      )}

      {/* Fallback dark overlay when the target hasn't been measured yet */}
      {(!rect || isMissing) && (
        <div className="absolute inset-0 bg-black/55" />
      )}

      {/* Bubble */}
      <div
        data-coachmark-bubble
        className={cn(
          "absolute max-w-[300px] w-[88vw] rounded-2xl bg-background shadow-xl border border-border p-4 animate-fade-in overflow-y-auto"
        )}
        style={{
          top: bubbleTop,
          left: bubbleLeft,
          transform: bubbleTransform,
          maxHeight: `${VH - SAFE_TOP - SAFE_BOTTOM}px`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <h3 className="font-semibold text-sm leading-snug">
            {t(step.titleKey)}
          </h3>
          <button
            onClick={handleFinish}
            aria-label={t("common.close")}
            className="text-muted-foreground hover:text-foreground -m-1 p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed mb-3">
          {t(step.bodyKey)}
        </p>
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {stepIndex + 1} / {steps.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleFinish}
              className="text-[11px] text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              {t("coachmark.skip")}
            </button>
            <button
              onClick={() => {
                if (stepIndex < steps.length - 1) setStepIndex((i) => i + 1);
                else handleFinish();
              }}
              className="rounded-full bg-primary text-primary-foreground text-xs font-medium px-4 py-1.5 hover:bg-primary/90 transition-colors"
            >
              {stepIndex < steps.length - 1 ? t("coachmark.next") : t("coachmark.done")}
            </button>
          </div>
        </div>
      </div>

      {/* Pulse keyframes — inlined so this component is self-contained */}
      <style>{`
        @keyframes coachmarkPulse {
          0%   { box-shadow: 0 0 0 4px rgba(255,255,255,0.6),  0 0 0  8px rgba(255,255,255,0.25); }
          70%  { box-shadow: 0 0 0 4px rgba(255,255,255,0.6),  0 0 0 24px rgba(255,255,255,0); }
          100% { box-shadow: 0 0 0 4px rgba(255,255,255,0.6),  0 0 0  8px rgba(255,255,255,0); }
        }
      `}</style>
    </div>
  );
};

export const shouldShowCoachmark = (): boolean => {
  try {
    return localStorage.getItem(COACHMARK_SEEN_KEY) !== "true";
  } catch {
    return false;
  }
};

export const resetCoachmarkSeen = (): void => {
  try {
    localStorage.removeItem(COACHMARK_SEEN_KEY);
  } catch { /* ignore */ }
};
