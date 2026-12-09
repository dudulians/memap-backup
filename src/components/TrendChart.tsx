import { useState, useMemo, useEffect } from "react";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getTrackerIcon } from "@/lib/categoryHelpers";
import { useTranslation } from "react-i18next";
import { localizeTrackerTitle } from "@/lib/trackerLocalize";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ru as ruLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTheme, type AppTheme } from "@/lib/theme";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface TrendChartProps {
  trackers: Tracker[];
  entries: TrackerEntry[];
  /**
   * When set, force-select these tracker IDs and pin range to 30d.
   * Used by the Connections tab → tap-a-pair → jump-to-trends flow.
   * Re-applies on every reference change so re-tapping the same pair
   * works even after the user manually fiddled with filters.
   */
  prefilterIds?: string[];
  /**
   * New screens (Aurora UX, Oct 2026): no tiny uppercase title (the
   * Charts tab is the heading), localized range buttons ("30 дней", not
   * "30d") big enough to tap, readable chip and footer text, and the
   * 1.8.0 card. Classic leaves it off and keeps its old look.
   */
  roomy?: boolean;
}

type TimeRange = "7d" | "30d" | "90d" | "1y";

const RANGE_DAYS: Record<TimeRange, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "1y": 365,
};

// Default vivid palette — used by most themes. Distinct per tracker
// ID (not category) so no two lines look the same.
const DEFAULT_PALETTE = [
  "#a78bfa", // violet
  "#f87171", // red
  "#34d399", // emerald
  "#fb923c", // orange
  "#60a5fa", // blue
  "#facc15", // yellow
  "#f472b6", // pink
  "#2dd4bf", // teal
  "#818cf8", // indigo
  "#4ade80", // green
  "#e879f9", // fuchsia
  "#fbbf24", // amber
];

// Hush palette — muted earth tones to harmonise with the linen +
// pastel-tinted-glass aesthetic. Vivid hex colours from
// DEFAULT_PALETTE clashed with the wallpaper bg.
const HUSH_PALETTE = [
  "#8fa886", // sage
  "#c9a3ad", // dusty rose
  "#91a4b6", // blue-grey
  "#c9a86b", // warm gold (kept — Hush's "немного золота" accent)
  "#a89bbf", // soft lavender
  "#9bbfa8", // mint-grey
  "#b88a96", // mauve (replaces terracotta — pinker, less orange)
  "#a09a90", // pewter
  "#7a8e72", // deep sage
  "#a8889a", // muted plum
  "#7d92a8", // deep blue-grey
  "#a89070", // softened amber-tan
];

// Terra palette — warm earth: terracotta, ochre, kraft, clay,
// olive. Saturation tuned to read on warm parchment / clay-bg
// without the cool jewel tones of DEFAULT_PALETTE jumping out.
const TERRA_PALETTE = [
  "#b86048", // terracotta
  "#7a8a5c", // olive
  "#c98a48", // ochre
  "#8a6850", // kraft brown
  "#a87a90", // dusty mauve
  "#6b8870", // sage moss
  "#c9a36a", // honey
  "#9a5e58", // brick
  "#5d7558", // deep olive
  "#a08070", // taupe
  "#c47860", // rust
  "#9c8a5a", // warm sand
];

// Pop palette — saturated cool blues / cyans / mints harmonising
// with the cool-blue mesh and glass-pebble aesthetic.
const POP_PALETTE = [
  "#3b8fd9", // sky blue
  "#52b3c4", // teal
  "#8c66e0", // electric violet
  "#10b981", // emerald
  "#5e7cd9", // periwinkle
  "#23a8b8", // ocean
  "#7a9bd9", // dusty blue
  "#06d4d4", // cyan
  "#5468d4", // deep blue
  "#9747e8", // vivid violet
  "#3fc888", // mint
  "#8eb6d9", // pale steel
];

const getPaletteForTheme = (theme: AppTheme): string[] => {
  if (theme === "hush") return HUSH_PALETTE;
  if (theme === "terra") return TERRA_PALETTE;
  if (theme === "pop") return POP_PALETTE;
  return DEFAULT_PALETTE;
};

// 7d → dots per lane. 30d/90d → weekly bars. 1y → monthly bars.
const bucketSize = (range: TimeRange) => {
  if (range === "7d") return 1;
  if (range === "1y") return 30;
  return 7;
};

/**
 * Short label for the X-axis tick. Locale-aware so Russian users see
 * "5 мая" instead of "May 5". Kept short — only the bucket-end date
 * fits on a tiny mobile X-axis tick.
 */
const bucketLabel = (range: TimeRange, date: Date, locale: string): string => {
  if (range === "1y") return date.toLocaleDateString(locale, { month: "short" });
  if (range === "7d") return date.toLocaleDateString(locale, { weekday: "short", day: "numeric" });
  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
};

/**
 * Rich label for the Tooltip title. For weekly buckets (30d, 90d)
 * this is a range like "29 апр – 5 мая" preceded by "Неделя" so the
 * user sees the bucket is a WEEK, not a single day — addresses the
 * misleading "May 5" tooltip header on the aggregated chart.
 * For monthly (1y) and daily (7d) buckets, falls back to the short
 * label.
 */
const bucketTooltipTitle = (
  range: TimeRange,
  bucketStart: Date,
  bucketEnd: Date,
  locale: string,
  isRu: boolean,
): string => {
  if (range === "1y") {
    return bucketEnd.toLocaleDateString(locale, { month: "long", year: "numeric" });
  }
  if (range === "7d") {
    return bucketEnd.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" });
  }
  // Weekly (30d, 90d) — show explicit date range so user knows it
  // covers seven days, not one.
  const start = bucketStart.toLocaleDateString(locale, { month: "short", day: "numeric" });
  const end = bucketEnd.toLocaleDateString(locale, { month: "short", day: "numeric" });
  return isRu ? `Неделя ${start} – ${end}` : `Week of ${start} – ${end}`;
};

/**
 * Format a count of days with the correct plural suffix in the active
 * language. Russian uses three plural forms (день / дня / дней) with
 * the standard /100 + /10 modulo rules. English just s/no-s.
 */
const formatDayCount = (count: number, isRu: boolean): string => {
  if (!isRu) return `${count} ${count === 1 ? "day" : "days"}`;
  const m100 = count % 100;
  const m10 = count % 10;
  let word: string;
  if (m100 >= 11 && m100 <= 14) word = "дней";
  else if (m10 === 1) word = "день";
  else if (m10 >= 2 && m10 <= 4) word = "дня";
  else word = "дней";
  return `${count} ${word}`;
};

/** Short tick suffix for Y-axis only — compact form. */
const dayTickSuffix = (count: number, isRu: boolean): string =>
  isRu ? `${count} дн` : `${count}d`;

export const TrendChart = ({ trackers, entries, prefilterIds, roomy = false }: TrendChartProps) => {
  const { t, i18n } = useTranslation();
  // Used by the date-range tooltip + plural day-count formatter.
  // Re-derived on every render — cheap, and stays in sync with the
  // i18n language switcher without needing its own state.
  const isRu = (i18n.language || "en").startsWith("ru");
  const [range, setRange] = useState<TimeRange>("30d");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // Period offset in WINDOWS (not days). 0 = current window ending today;
  // 1 = previous window of the same length; etc. Lets the user step
  // back/forward through history with ← / → buttons.
  const [offset, setOffset] = useState(0);

  // Theme-aware palette. CSS handles theme-specific colours for most
  // surfaces, but Recharts strokes are React props (hex strings), so
  // we need a theme-aware swap here. Re-pick on every theme change.
  const [activeTheme, setActiveTheme] = useState<AppTheme>(() => getTheme());
  useEffect(() => {
    const handler = () => setActiveTheme(getTheme());
    window.addEventListener("memap-theme-changed", handler);
    return () => window.removeEventListener("memap-theme-changed", handler);
  }, []);
  const PALETTE = useMemo(() => getPaletteForTheme(activeTheme), [activeTheme]);

  // External pre-filter (e.g. user tapped a correlation in Connections).
  // Reset selection to those IDs and pin range to 30d — short enough to
  // still see pattern shape, long enough that real co-occurrence shows.
  useEffect(() => {
    if (prefilterIds && prefilterIds.length > 0) {
      setSelectedIds(new Set(prefilterIds));
      setRange("30d");
      setOffset(0);
    }
  }, [prefilterIds]);

  // Reset offset whenever the range size changes — the user just picked
  // a new window length, so anchor it to "now" again.
  useEffect(() => {
    setOffset(0);
  }, [range]);

  const days = RANGE_DAYS[range];
  const bucket = bucketSize(range);
  const isAggregated = range !== "7d";

  // Memoize derived tracker arrays so downstream useMemos (color map,
  // chart data) don't see a fresh reference on every render.
  const activeTrackers = useMemo(
    () => trackers.filter((t) => !t.archived),
    [trackers]
  );
  const visibleTrackers = useMemo(
    () =>
      selectedIds.size === 0
        ? activeTrackers
        : activeTrackers.filter((t) => selectedIds.has(t.id)),
    [activeTrackers, selectedIds]
  );

  // Sequential color assignment by stable order. Used to be a hash
  // of tracker.id which gave random palette slots — with only 3
  // trackers two could land on visually similar colours (e.g. slot
  // 0 violet + slot 8 indigo). Now slot 0 → tracker 0, slot 1 →
  // tracker 1, etc. With ≤12 trackers every line gets a unique,
  // visually distinct colour.
  const trackerColorMap = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...activeTrackers].sort((a, b) => {
      const ai = a.sortIndex ?? Number.MAX_SAFE_INTEGER;
      const bi = b.sortIndex ?? Number.MAX_SAFE_INTEGER;
      if (ai !== bi) return ai - bi;
      return (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
    });
    sorted.forEach((tr, i) => {
      map.set(tr.id, PALETTE[i % PALETTE.length]);
    });
    return map;
  }, [activeTrackers, PALETTE]);

  const colorFor = (tracker: Tracker): string =>
    trackerColorMap.get(tracker.id) ?? PALETTE[0];

  // Index entries by `${trackerId}:${YYYY-MM-DD}` for O(1) lookup. Used by
  // both the aggregated chart (30d/90d/1y) and the strips view (7d).
  const entryMap = useMemo(() => {
    const map = new Map<string, TrackerEntry>();
    for (const e of entries) {
      map.set(`${e.trackerId}:${e.date}`, e);
    }
    return map;
  }, [entries]);

  // Local-date string formatter — avoids the UTC drift of toISOString
  // when computing date stamps in non-UTC timezones (e.g. UAE = UTC+4).
  // The user saved her entries with local-date stamps elsewhere in the
  // app, so the chart MUST use the same format or lookups miss.
  const toLocalDateStr = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  // Window end date — today minus (offset windows worth of days).
  // offset=0 means the window ends today; offset=1 means it ends the day
  // BEFORE the current window starts, etc.
  const windowEnd = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - offset * days);
    return d;
  }, [offset, days]);

  // Aggregated chart data — each point = one bucket (week or month) with
  // the count of significant days per tracker. Only used when range !=
  // "7d" (the 7-day view uses a strips layout below, not recharts).
  // Wrapped in useMemo so legend hovers / tooltip moves don't trigger
  // rebuilds; only changes to inputs do.
  const chartData = useMemo(() => {
    if (range === "7d") return [] as Record<string, any>[];

    const bucketCount = Math.ceil(days / bucket);
    const data: Record<string, any>[] = [];

    for (let b = bucketCount - 1; b >= 0; b--) {
      const bucketEnd = new Date(windowEnd);
      bucketEnd.setDate(windowEnd.getDate() - b * bucket);
      const bucketStart = new Date(bucketEnd);
      bucketStart.setDate(bucketEnd.getDate() - bucket + 1);

      // Both labels stored — short one on X-axis tick, rich one on
      // the tooltip header. dateRange is what makes the bucket
      // honest: "Неделя 29 апр – 5 мая" not just "5 мая".
      const label = bucketLabel(range, bucketEnd, i18n.language);
      const dateRange = bucketTooltipTitle(range, bucketStart, bucketEnd, i18n.language, isRu);
      const point: Record<string, any> = { date: label, dateRange };

      for (const tracker of activeTrackers) {
        let count = 0;
        for (let d = 0; d < bucket; d++) {
          const day = new Date(bucketStart);
          day.setDate(bucketStart.getDate() + d);
          const dateStr = toLocalDateStr(day);
          const entry = entryMap.get(`${tracker.id}:${dateStr}`);
          if (entry) {
            const sig = tracker.problemWhen === "yes" ? entry.value : !entry.value;
            if (sig) count++;
          }
        }
        point[tracker.id] = count;
      }
      data.push(point);
    }
    return data;
  }, [range, days, bucket, entryMap, activeTrackers, windowEnd, i18n.language, isRu]);

  // 7-day strips: list of date stamps + labels for the row headers.
  // Anchored at `windowEnd` (= today shifted by `offset` windows).
  // Local-date strings (NOT toISOString) so they match how the rest
  // of the app stores entries — see toLocalDateStr above.
  const dateLocale = i18n.language === "ru" ? ruLocale : undefined;
  const sevenDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(windowEnd);
      d.setDate(windowEnd.getDate() - (6 - i));
      return {
        dateStr: toLocalDateStr(d),
        // 2-letter weekday — short, identical visual weight across
        // locales. EN: "Mo Tu We Th Fr Sa Su"; RU: "пн вт ср чт пт сб вс".
        weekday: format(d, "EEEEEE", { locale: dateLocale }),
        // Day number for the explicit date label the user asked for.
        dayNumber: d.getDate(),
      };
    });
  }, [range, entries, dateLocale, windowEnd]);

  const toggleTracker = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // Y axis ticks for aggregated mode (7 for weekly, 30 for monthly).
  const yMax = bucket;
  const countTicks = [0, Math.round(yMax / 2), yMax];

  // Window-range label for the navigation row. Shows the actual dates
  // covered ("23 апр – 29 апр" for 7d, "30 мар – 29 апр" for 30d, etc.)
  // so the user knows exactly what period she's looking at when she
  // shifts back/forward via the arrows.
  const windowStart = useMemo(() => {
    const d = new Date(windowEnd);
    d.setDate(windowEnd.getDate() - days + 1);
    return d;
  }, [windowEnd, days]);
  const dateRangeLabel = useMemo(() => {
    // Same year? Hide the year (compact). Different year? Show both.
    const sameYear = windowStart.getFullYear() === windowEnd.getFullYear();
    const startFmt = sameYear ? "d MMM" : "d MMM yyyy";
    const endFmt = sameYear ? "d MMM" : "d MMM yyyy";
    const startStr = format(windowStart, startFmt, { locale: dateLocale });
    const endStr = format(windowEnd, endFmt, { locale: dateLocale });
    return `${startStr} – ${endStr}`;
  }, [windowStart, windowEnd, dateLocale]);

  return (
    <Card
      className={cn(
        "animate-fade-in",
        roomy ? "rounded-[22px] border border-foreground/[0.12] bg-foreground/[0.07] shadow-none p-4" : "card-premium breathing-space",
      )}
    >
      <div className="space-y-4">
        {/* Range, roomy: four equal buttons with words, no title. */}
        {roomy && (
          <div className="grid grid-cols-4 gap-1 rounded-full bg-foreground/[0.06] p-1">
            {(["7d", "30d", "90d", "1y"] as TimeRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                aria-pressed={range === r}
                className={cn(
                  "h-11 rounded-full text-[15px] font-semibold transition-colors",
                  range === r ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground",
                )}
              >
                {t(`trendChart.range${r}`)}
              </button>
            ))}
          </div>
        )}
        {/* Header */}
        {!roomy && <div className="flex items-center justify-between">
          <h3 className="font-medium text-sm tracking-wide uppercase text-muted-foreground">
            {t("trendChart.title")}
          </h3>
          <div className="flex gap-1">
            {(["7d", "30d", "90d", "1y"] as TimeRange[]).map((r) => (
              <Button
                key={r}
                variant={range === r ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs rounded-full"
                onClick={() => setRange(r)}
              >
                {r}
              </Button>
            ))}
          </div>
        </div>}

        {/* Date-range navigation row — left arrow shifts back one
            window, right arrow shifts forward (disabled at offset 0
            since "future" doesn't exist). Centre label shows the
            actual dates covered so the user knows exactly what
            period she's looking at, not just "30 days back". */}
        <div className="flex items-center justify-center gap-2 -mt-1">
          <button
            type="button"
            onClick={() => setOffset((o) => o + 1)}
            className={cn("rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors", roomy ? "h-11 w-11" : "h-7 w-7")}
            aria-label={t("trendChart.shiftBack")}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={() => setOffset(0)}
            disabled={offset === 0}
            className={cn("text-foreground/80 tabular-nums px-2 py-1 rounded-md hover:bg-muted/50 disabled:opacity-100 disabled:cursor-default transition-colors min-w-[140px] text-center", roomy ? "text-[15px] font-semibold" : "text-xs")}
            aria-label={t("trendChart.resetToToday")}
          >
            {dateRangeLabel}
          </button>
          <button
            type="button"
            onClick={() => setOffset((o) => Math.max(0, o - 1))}
            disabled={offset === 0}
            className={cn("rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors disabled:opacity-30 disabled:cursor-default", roomy ? "h-11 w-11" : "h-7 w-7")}
            aria-label={t("trendChart.shiftForward")}
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Tracker legend chips */}
        {/* Roomy: one scrolling row, so the chart stays on screen. */}
        <div className={cn("flex shrink-0 gap-2 pb-1", roomy ? "-mx-4 px-4 overflow-x-auto scrollbar-hide" : "flex-wrap")}>
          {selectedIds.size > 0 && (
            <button
              onClick={() => setSelectedIds(new Set())}
              className={cn("shrink-0 rounded-full font-medium bg-muted/50 text-muted-foreground hover:bg-muted transition-all", roomy ? "h-10 px-4 text-[15px]" : "px-3 py-1.5 text-xs")}
            >
              {t("trendChart.showAll")}
            </button>
          )}
          {activeTrackers.map((t) => {
            const isActive = selectedIds.size === 0 || selectedIds.has(t.id);
            const color = colorFor(t);
            return (
              <button
                key={t.id}
                onClick={() => toggleTracker(t.id)}
                className={cn("shrink-0 flex items-center gap-2 rounded-full font-medium transition-all", roomy ? "h-10 px-3.5 text-[15px]" : "px-3 py-1.5 text-xs")}
                style={
                  isActive
                    ? { backgroundColor: `${color}18`, color, border: `1px solid ${color}44` }
                    : { backgroundColor: "transparent", color: "#94a3b8", border: "1px solid #e2e8f040", opacity: 0.5 }
                }
              >
                {/* Line swatch matching chart style */}
                <span style={{ display: "flex", alignItems: "center", gap: 0, flexShrink: 0 }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: isActive ? color : "#94a3b8", display: "inline-block" }} />
                  <span style={{ width: 10, height: 2, backgroundColor: isActive ? color : "#94a3b8", display: "inline-block" }} />
                  <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: isActive ? color : "#94a3b8", display: "inline-block" }} />
                </span>
                {(() => {
                  const LIcon = getTrackerIcon(t.title, t.category);
                  return <LIcon className={roomy ? "h-4 w-4" : "h-3 w-3"} strokeWidth={1.75} />;
                })()}
                <span className={cn("truncate", roomy ? "max-w-[220px]" : "max-w-[80px]")}>{localizeTrackerTitle(t.title)}</span>
              </button>
            );
          })}
        </div>

        {/* Chart body — strips for 7d (much more readable than dots on
            lanes), recharts LineChart for aggregated 30d/90d/1y. */}
        {range === "7d" ? (
          visibleTrackers.length === 0 ? (
            <div className={cn("py-10 text-center text-muted-foreground", roomy ? "text-[15px]" : "text-xs")}>
              {t("trendChart.noTrackers")}
            </div>
          ) : (
            <div className="space-y-1.5 py-1">
              {visibleTrackers.map((tracker) => {
                const color = colorFor(tracker);
                const Icon = getTrackerIcon(tracker.title, tracker.category);
                return (
                  <div key={tracker.id} className="flex items-center gap-2">
                    {/* Row label: tracker icon + title */}
                    <div className={cn("shrink-0 flex items-center gap-1.5", roomy ? "w-[104px]" : "w-[70px]")}>
                      <Icon
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={1.75}
                        style={{ color }}
                      />
                      <span className={cn("truncate text-foreground/80", roomy ? "text-[14px] font-medium" : "text-[11px]")}>
                        {localizeTrackerTitle(tracker.title)}
                      </span>
                    </div>
                    {/* 7 day cells. Cells use the SAME semantic palette
                        as the calendar in Overview — strong (red) for
                        a significant day, balanced (green) for a
                        recorded-but-not-significant day, neutral grey
                        for a missed day. The user's read: "is this day
                        important or not?" matters more than which
                        tracker it belongs to (the tracker name + icon
                        are right next to the row already). */}
                    <div className="grid grid-cols-7 gap-1 flex-1">
                      {sevenDays.map((day) => {
                        const entry = entryMap.get(`${tracker.id}:${day.dateStr}`);
                        // Three states:
                        //   missing      → solid muted grey (no entry)
                        //   significant  → red (strong) — problem signal
                        //   not-sig.     → green (balanced) — recorded
                        //                  but not the "problem" answer
                        if (!entry) {
                          return (
                            <div
                              key={day.dateStr}
                              className="h-7 rounded-md bg-muted-foreground/15"
                            />
                          );
                        }
                        const sig =
                          tracker.problemWhen === "yes" ? entry.value : !entry.value;
                        return (
                          <div
                            key={day.dateStr}
                            className={cn(
                              "h-7 rounded-md",
                              sig ? "bg-strong/70" : "bg-balanced/70",
                            )}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {/* Day labels row — date number on top (bold, primary
                  info), weekday below (small, muted, supporting
                  context). User asked for actual dates instead of
                  just weekday letters; both are now visible. */}
              <div className="flex items-center gap-2 pt-1.5">
                <div className={cn("shrink-0", roomy ? "w-[104px]" : "w-[70px]")} />
                <div className="grid grid-cols-7 gap-1 flex-1">
                  {sevenDays.map((day) => (
                    <div
                      key={day.dateStr}
                      className="flex flex-col items-center leading-tight"
                    >
                      <span className={cn("font-semibold text-foreground/80 tabular-nums", roomy ? "text-[14px]" : "text-[11px]")}>
                        {day.dayNumber}
                      </span>
                      <span className={cn("text-muted-foreground/80 lowercase", roomy ? "text-[12px]" : "text-[9px]")}>
                        {day.weekday}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        ) : (
          // touch-action: pan-y — surgical fix. Allows native VERTICAL
          // scroll (so the page still scrolls when the user has many
          // trackers and needs to reach lower content), but blocks
          // native horizontal pan/zoom. Result:
          //   • Vertical swipe → page scrolls normally ✓
          //   • Horizontal swipe → recharts gets raw pointer events
          //     for tooltip tracking, no page wiggle ✓
          // Earlier `touch-action: none` blocked everything — fixed
          // the wiggle but broke vertical scroll, which is what the
          // user just complained about ("теперь не могу проскроллить
          // вниз"). pan-y is the right balance.
          <div className="h-[200px] w-full" style={{ touchAction: "pan-y" }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: roomy ? 12 : 10, fill: "#94a3b8" }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: roomy ? 12 : 10 }}
                  tickLine={false}
                  axisLine={false}
                  domain={[0, yMax]}
                  ticks={countTicks}
                  tickFormatter={(v) => dayTickSuffix(v, isRu)}
                  width={isRu ? 42 : 32}
                />
                <Tooltip
                  contentStyle={{
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "0.75rem",
                    fontSize: "11px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    maxHeight: "120px",
                    overflowY: "auto",
                    padding: "6px 10px",
                  }}
                  itemStyle={{ padding: "1px 0" }}
                  wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                  // Pin tooltip to the top of the chart (Y = 0). Without
                  // this, recharts repositions the tooltip vertically to
                  // hover near each data point — when the user pans
                  // horizontally between dates of varying values the
                  // tooltip visibly "jitters" up and down. X still
                  // tracks the cursor naturally.
                  position={{ y: 0 }}
                  // Disable the tooltip's own slide animation. It made
                  // the box feel laggy on iOS when moving fast.
                  isAnimationActive={false}
                  // Header — show the explicit date range stored on
                  // each chart point (e.g. "Неделя 29 апр – 5 мая")
                  // so the bucket is honest. Falls back to the short
                  // X-axis label if dateRange is missing.
                  labelFormatter={(label, payload) => {
                    const richTitle = payload?.[0]?.payload?.dateRange;
                    return richTitle ?? label;
                  }}
                  formatter={(value: any, name: string) => {
                    const tracker = activeTrackers.find((t) => t.id === name);
                    if (!tracker || value === null || value === 0) return [null, null];
                    return [formatDayCount(value, isRu), localizeTrackerTitle(tracker.title)];
                  }}
                  filterNull
                />
                {visibleTrackers.map((tracker) => {
                  const color = colorFor(tracker);
                  return (
                    <Line
                      key={tracker.id}
                      type="monotone"
                      dataKey={tracker.id}
                      stroke={color}
                      strokeWidth={2}
                      dot={{ r: 3, fill: color }}
                      activeDot={{ r: 5, fill: color }}
                      connectNulls
                      name={tracker.id}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <p className={cn("text-center text-muted-foreground", roomy ? "text-[15px] leading-snug" : "text-[10px]")}>
          {range === "7d"
            ? t("trendChart.footerStrips")
            : range === "1y"
              ? t("trendChart.footerAggYear")
              : t("trendChart.footerAggWeek")}
        </p>
      </div>
    </Card>
  );
};
