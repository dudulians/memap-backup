import { useState, useRef, useCallback } from "react";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GripVertical, Check, X, Trash2 } from "lucide-react";
import { getTrackerIcon, getCategoryColor } from "@/lib/categoryHelpers";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { localizeTrackerTitle, localizeTrackerQuestion } from "@/lib/trackerLocalize";
import { haptics } from "@/lib/haptics";

interface SwipeableTrackerCardProps {
  tracker: Tracker;
  selectedDateEntry: TrackerEntry | undefined;
  onAnswer: (trackerId: string, value: boolean) => void;
  onOpenDetails: (tracker: Tracker) => void;
  onDelete?: (tracker: Tracker) => void;
  dragHandleProps?: any;
  isDragging?: boolean;
  showButtons?: boolean;
  compact?: boolean;
}

// 60 px is the smallest distance the user has to drag before the swipe
// "commits". Was 100 — that worked fine on a 414 pt phone with Tinder-
// style finger placement, but the user reported having to drag almost
// half-way across the card AND arc her finger downward to register a
// swipe-right. 60 px (~15 % of typical card width) reads as a deliberate
// flick without requiring a full diagonal motion.
const SWIPE_THRESHOLD = 60;

const isHapticEnabled = (): boolean => {
  try {
    const raw = localStorage.getItem("memap_session_settings");
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    // Haptics are now their own setting. Fall back to soundEnabled
    // for users who upgrade from the combined-toggle era so we don't
    // silently flip vibration back on against their wishes.
    if (typeof parsed?.hapticsEnabled === "boolean") {
      return parsed.hapticsEnabled;
    }
    return parsed?.soundEnabled !== false;
  } catch {
    return true;
  }
};

export const SwipeableTrackerCard = ({
  tracker,
  selectedDateEntry,
  onAnswer,
  onOpenDetails,
  onDelete,
  dragHandleProps,
  isDragging,
  showButtons = true,
  compact = false,
}: SwipeableTrackerCardProps) => {
  const { t } = useTranslation();
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [showDeleteBar, setShowDeleteBar] = useState(false);
  // Set to ±1 for a beat after a swipe commit so the card slides a bit
  // further in the answer direction and dims, then springs back — the
  // "flick and return" flourish that lets each answer feel physical
  // rather than snapping to 0 without acknowledgement.
  const [committingDirection, setCommittingDirection] = useState<-1 | 0 | 1>(0);
  const startX = useRef(0);
  const currentDx = useRef(0);
  // Pointer-down timestamp for flick-velocity detection. A short fast
  // flick should commit a swipe even if it didn't reach the full 60 px
  // distance threshold — that's what "feels responsive" means.
  const touchStartTime = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didLongPress = useRef(false);
  const activePointerId = useRef<number | null>(null);
  // Only call setPointerCapture AFTER movement crosses a threshold. If we
  // capture on pointerdown, iOS Safari steals the synthesized click on nearby
  // buttons for taps anywhere in this zone and neighboring siblings.
  const hasCaptured = useRef(false);
  const CAPTURE_THRESHOLD = 8;

  const Icon = getTrackerIcon(tracker.title, tracker.category);
  const categoryColor = getCategoryColor(tracker.category);

  const clearLongPress = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const startLongPress = useCallback(() => {
    didLongPress.current = false;
    longPressTimer.current = setTimeout(() => {
      didLongPress.current = true;
      if (onDelete) {
        // Native Capacitor haptic via lib/haptics — navigator.vibrate
        // alone is a no-op on iOS Safari, which is why long-press
        // never buzzed on iPhone before.
        if (isHapticEnabled()) haptics.medium();
        setShowDeleteBar(true);
      }
    }, 500);
  }, [onDelete]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore gestures that started on the drag handle or buttons
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("[data-drag-handle]")) return;
    if (activePointerId.current !== null) return;

    activePointerId.current = e.pointerId;
    // NOTE: do NOT setPointerCapture here — only after the user clearly swipes.
    hasCaptured.current = false;
    startX.current = e.clientX;
    currentDx.current = 0;
    touchStartTime.current = Date.now();
    setIsSwiping(true);
    setSwipeX(0);
    startLongPress();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    const dx = e.clientX - startX.current;
    currentDx.current = dx;
    if (Math.abs(dx) > 10) clearLongPress();
    // Promote to captured pointer only once horizontal motion is unambiguous.
    if (!hasCaptured.current && Math.abs(dx) > CAPTURE_THRESHOLD) {
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
      hasCaptured.current = true;
    }
    setSwipeX(dx);
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    if (hasCaptured.current) {
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
    }
    hasCaptured.current = false;
    clearLongPress();
    const dx = currentDx.current;
    const absX = Math.abs(dx);
    const elapsed = Math.max(1, Date.now() - touchStartTime.current);
    const velocityX = absX / elapsed; // px per ms
    activePointerId.current = null;
    setIsSwiping(false);
    setSwipeX(0);
    currentDx.current = 0;

    // Two ways to commit a swipe:
    //   1. Distance — drag past SWIPE_THRESHOLD (60 px). Slow, deliberate.
    //   2. Velocity — fast flick (>=0.5 px/ms) with at least 25 px of travel.
    // Either path is forgiving so the user doesn't need a long, slow drag.
    // The DailySession card uses the same pattern — keeps the gesture
    // language consistent across the two card-swipe surfaces.
    const distanceTrigger = absX >= SWIPE_THRESHOLD;
    const velocityTrigger = velocityX >= 0.5 && absX >= 25;

    if (distanceTrigger || velocityTrigger) {
      // Native Capacitor haptic on commit. The Cards screen swipe used
      // to be silent on iPhone — long-press tried navigator.vibrate
      // (no-op on iOS) and the swipe itself never asked for a haptic
      // at all. Routed through lib/haptics so it's the exact same call
      // as the Settings diagnostic test, which the user confirmed
      // works on her device.
      if (isHapticEnabled()) haptics.medium();
      // Kick off the flick-and-return flourish (see committingDirection
      // declaration). 280 ms hold lets the outward flight reach ~70%
      // of its peak before the return starts — the earlier 220 ms
      // felt cut short (the card barely moved before snapping back).
      const dir: -1 | 1 = dx > 0 ? 1 : -1;
      setCommittingDirection(dir);
      if (dx > 0) onAnswer(tracker.id, true);
      else onAnswer(tracker.id, false);
      window.setTimeout(() => setCommittingDirection(0), 280);
    }
  };

  const getSwipeOpacity = () => {
    return Math.min(Math.abs(swipeX) / SWIPE_THRESHOLD, 1);
  };

  const isAnswered = selectedDateEntry !== undefined;
  const currentAnswer = selectedDateEntry?.value;
  const yesIsSignificant = tracker.problemWhen === "yes";

  // Fire-once latch: whichever of pointerup/click arrives first wins.
  // iOS Safari sometimes skips the synthesized click; desktop fires both.
  const answerLatch = useRef(false);
  const fireAnswer = (e: React.SyntheticEvent, value: boolean) => {
    e.stopPropagation();
    if (answerLatch.current) return;
    answerLatch.current = true;
    if (isHapticEnabled()) haptics.tap();
    onAnswer(tracker.id, value);
    setTimeout(() => { answerLatch.current = false; }, 0);
  };

  return (
    <div className="relative">
      {/* Swipe indicators */}
      <div
        className={`absolute inset-y-0 left-0 w-24 flex items-center justify-start pl-4 rounded-l-2xl transition-opacity ${yesIsSignificant ? "bg-balanced/20" : "bg-strong/20"}`}
        style={{ opacity: swipeX < 0 ? getSwipeOpacity() : 0 }}
      >
        <div className={`flex items-center gap-2 font-medium ${yesIsSignificant ? "text-balanced" : "text-strong"}`}>
          <X className="h-6 w-6" />
          <span>{t("common.no")}</span>
        </div>
      </div>
      <div
        className={`absolute inset-y-0 right-0 w-24 flex items-center justify-end pr-4 rounded-r-2xl transition-opacity ${yesIsSignificant ? "bg-strong/20" : "bg-balanced/20"}`}
        style={{ opacity: swipeX > 0 ? getSwipeOpacity() : 0 }}
      >
        <div className={`flex items-center gap-2 font-medium ${yesIsSignificant ? "text-strong" : "text-balanced"}`}>
          <span>{t("common.yes")}</span>
          <Check className="h-6 w-6" />
        </div>
      </div>

      {/* Main card */}
      <Card
        ref={cardRef}
        style={{
          // Finger-follow + a tilt so the card reads as a physical sheet
          // being tipped, not a flat UI plate sliding. During the brief
          // commit window (committingDirection !== 0) an extra 140 px in
          // the answer direction, a scale-down to 0.94 and a fade to 0.55
          // opacity together sell the "flick" — earlier gentler values
          // (2° tilt, 90 px flick, 0.78 opacity) were too subtle to read
          // on real devices in daily use.
          //
          // Transition applies ONLY after release (isSwiping === false).
          // During drag the card must follow the finger 1:1 — with the
          // transition always on, every pointermove triggered a tween
          // and the card visibly trailed the finger, forcing overshoot
          // to commit a swipe.
          //
          // Easing is cubic-bezier(0.22, 1, 0.36, 1) — ease-out-expo, the
          // Apple-clean deceleration curve. A springier bounce read as
          // toy-like on a serious tracker in earlier tests.
          transform: `translateX(${swipeX + committingDirection * 140}px) rotate(${(swipeX + committingDirection * 140) * 0.05}deg) scale(${committingDirection !== 0 ? 0.94 : 1})`,
          opacity: committingDirection !== 0 ? 0.55 : 1,
          transition: !isSwiping
            ? "transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 400ms cubic-bezier(0.22, 1, 0.36, 1)"
            : undefined,
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (onDelete) {
            // Route through lib/haptics so the central hapticsEnabled
            // gate respects the Settings toggle. The old direct
            // navigator.vibrate call was a no-op on iOS Safari anyway
            // and bypassed the gate everywhere else.
            haptics.medium();
            setShowDeleteBar(true);
          }
        }}
        className={cn(
          "card-premium animate-fade-in overflow-hidden select-none",
          isDragging && "shadow-2xl opacity-50"
        )}
      >
        {/* Swipe-capture zone — everything here reacts to horizontal drag.
            Buttons below live OUTSIDE this zone so taps are never stolen. */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onClick={() => {
            if (didLongPress.current) {
              didLongPress.current = false;
              return;
            }
            if (!isSwiping && Math.abs(currentDx.current) < 10) onOpenDetails(tracker);
          }}
          style={{ touchAction: "pan-y" }}
          className={cn("cursor-pointer", compact ? "p-3" : "p-4", showButtons && "pb-0")}
        >
          <div className="flex items-start gap-3">
            <div
              data-tracker-icon
              className={cn(
                "flex items-center justify-center rounded-xl shrink-0",
                compact ? "w-9 h-9" : "w-11 h-11"
              )}
              style={{ backgroundColor: `hsl(var(--${categoryColor}) / 0.22)` }}
            >
              <Icon
                className={cn(compact ? "h-4 w-4" : "h-5 w-5")}
                strokeWidth={1.75}
                style={{ color: `hsl(var(--${categoryColor}-foreground, var(--foreground)))` }}
              />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className={cn("font-medium mb-1 leading-snug", compact ? "text-ms-small" : "text-ms-main")}>{localizeTrackerTitle(tracker.title)}</h3>
              <p className={cn("text-muted-foreground/80 leading-relaxed line-clamp-2", compact ? "text-ms-small" : "text-ms-small")}>
                {localizeTrackerQuestion(tracker.questionText, tracker.title)}
              </p>
            </div>
            {dragHandleProps && (
              <button
                {...dragHandleProps}
                data-drag-handle
                className="touch-none cursor-grab active:cursor-grabbing p-1 hover:bg-muted/40 rounded-lg transition-colors flex-shrink-0 opacity-40 hover:opacity-100"
                aria-label={t("swipeCard.dragToReorder")}
                onClick={(e) => e.stopPropagation()}
              >
                <GripVertical className="h-4 w-4 text-muted-foreground" />
              </button>
            )}
          </div>
        </div>
        {/* end swipe-capture zone */}

        <div className={cn(compact ? "px-3 pb-3" : "px-4 pb-4")}>
          {/* Yes/No Buttons — outside the swipe zone so taps always register */}
          {showButtons && (
            <div className="mt-3 flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => fireAnswer(e, false)}
                onClick={(e) => fireAnswer(e, false)}
                style={{ touchAction: "manipulation" }}
                className={cn(
                  "flex-1 rounded-full border-2 transition-all",
                  currentAnswer === false
                    ? yesIsSignificant
                      ? "bg-balanced text-balanced-foreground border-balanced font-semibold hover:bg-balanced/90"
                      : "bg-strong text-strong-foreground border-strong font-semibold hover:bg-strong/90"
                    : "bg-background border-border/70 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                )}
              >
                <X className="h-4 w-4 mr-1.5" />
                {t("common.no")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => fireAnswer(e, true)}
                onClick={(e) => fireAnswer(e, true)}
                style={{ touchAction: "manipulation" }}
                className={cn(
                  "flex-1 rounded-full border-2 transition-all",
                  currentAnswer === true
                    ? yesIsSignificant
                      ? "bg-strong text-strong-foreground border-strong font-semibold hover:bg-strong/90"
                      : "bg-balanced text-balanced-foreground border-balanced font-semibold hover:bg-balanced/90"
                    : "bg-background border-border/70 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                )}
              >
                <Check className="h-4 w-4 mr-1.5" />
                {t("common.yes")}
              </Button>
            </div>
          )}

          {/* Answer indicator (shown when buttons are hidden) */}
          {!showButtons && isAnswered && (
            <div className="mt-3 flex items-center gap-2">
              <div
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-ms-small font-medium",
                  currentAnswer === true
                    ? yesIsSignificant ? "bg-strong/10 text-strong" : "bg-balanced/10 text-balanced"
                    : yesIsSignificant ? "bg-balanced/10 text-balanced" : "bg-strong/10 text-strong"
                )}
              >
                {currentAnswer === true ? (
                  <>
                    <Check className="h-3 w-3" />
                    {t("common.yes")}
                  </>
                ) : (
                  <>
                    <X className="h-3 w-3" />
                    {t("common.no")}
                  </>
                )}
              </div>
              <span className="text-ms-small text-muted-foreground">{t("swipeCard.swipeToChange")}</span>
            </div>
          )}

          {/* Swipe hint for unanswered (when no buttons) */}
          {!showButtons && !isAnswered && (
            <div className="mt-3 text-ms-small text-muted-foreground text-center">
              {t("swipeCard.swipeHint")}
            </div>
          )}
        </div>

        {/* Long-press delete bar */}
        {showDeleteBar && onDelete && (
          <div className="flex items-center gap-2 px-4 py-2 border-t border-border/50 animate-fade-in">
            <Button
              variant="destructive"
              size="sm"
              className="flex-1 rounded-full"
              onClick={(e) => {
                e.stopPropagation();
                setShowDeleteBar(false);
                onDelete(tracker);
              }}
            >
              <Trash2 className="h-4 w-4 mr-1.5" />
              {t("common.delete")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={(e) => {
                e.stopPropagation();
                setShowDeleteBar(false);
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
};
