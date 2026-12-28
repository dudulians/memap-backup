import { setBaseScreen, track } from "@/lib/analytics";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { TodayTab } from "@/components/TodayTab";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { MapTab } from "@/components/MapTab";
import { avatarUrl, getAvatar } from "@/lib/avatar";
import { NotesTab } from "@/components/NotesTab";
import { CalendarDays, CircleUser, Earth, ListChecks, Map as MapIcon, Moon, NotebookPen, Sun, ArrowUp } from "lucide-react";
import { AddTrackerModal } from "@/components/AddTrackerModal";
import { SettingsModal } from "@/components/SettingsModal";
import { PeriodCalendar } from "@/components/PeriodCalendar";
import { YouSheet } from "@/components/YouSheet";
import { OnboardingTour, shouldShowTour } from "@/components/OnboardingTour";
import { OldUserTour } from "@/components/OldUserTour";
import { PlusHost } from "@/components/PlusHost";
import { applyTheme, getTheme, isNight, toggleNight } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import planetDay from "@/assets/globe/planet-day.webp";
import planetNight from "@/assets/globe/planet-night.webp";
import skyDay from "@/assets/globe/sky-day.webp";
import skyNight from "@/assets/globe/sky-night.webp";
/** sky-night.webp is 1199 × 1312: its bottom (at 1312/1199 of the width) fades into the colour of its last row, which
 *  goes on down the screen and deepens a little, so a zoomed-out ball still hangs in the sky */
const NIGHT_SKY_BELOW = "linear-gradient(to bottom, rgb(99 122 214 / 0) calc(100vw * 1312 / 1199 - 90px), rgb(99 122 214) calc(100vw * 1312 / 1199), rgb(76 92 186) 100%)";
import { AppTour } from "@/components/AppTour";
import { LinkMoment } from "@/components/LinkMoment";
import { GrowMoment } from "@/components/GrowMoment";
import { WorldBegun } from "@/components/WorldBegun";
import { ShareWorld } from "@/components/ShareWorld";
import { DoctorReport } from "@/components/DoctorReport";
import { WrappedHost } from "@/components/WrappedHost";
import { BrandMark } from "@/components/ui/brand-mark";
import { getEntries, getTrackers } from "@/lib/storage";
import { calendarOnly } from "@/lib/periodMark";
import { glows, markGlowSeen } from "@/lib/glowHints";

// "cards" is the Today tab (door hero, tonight's button, the question
// list); Yes/No answers live only in the evening session. Since 1.8.0 the
// bottom bar is Today / Patterns / Notes. Aurora UX (Nov 1 2026): the
// "patterns" tab is now the Map (islands); Patterns open inside an island.
type Tab = "cards" | "patterns" | "questions" | "notes";

const Index = () => {
  const { t } = useTranslation();
  // After "Open my map" (old-user upgrade) the first tab is the Map, once.
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    try {
      const first = localStorage.getItem("memap_open_tab");
      if (first === "patterns") {
        localStorage.removeItem("memap_open_tab");
        return "patterns";
      }
    } catch { /* Today */ }
    return "cards";
  });
  const tabRef = useRef(activeTab);
  tabRef.current = activeTab;
  // the tab underneath, for "where she left" and the screens she opens (Nov 8 2026)
  useEffect(() => { setBaseScreen(`tab:${activeTab}`); track("screen_viewed", { screen: `tab:${activeTab}` }); }, [activeTab]);
  // The World tab glows after her first evening until she opens it (glowHints.ts, her note Nov 10 2026)
  const [worldGlow, setWorldGlow] = useState(false);
  // what to tap next (her rule, Nov 15 2026): after the World's tour the Today tab lights up until she opens it
  const [todayNext, setTodayNext] = useState(() => { try { return localStorage.getItem("memap_today_next") === "1"; } catch { return false; } });
  useEffect(() => {
    const on = () => setTodayNext(true);
    window.addEventListener("memap-today-next", on);
    return () => window.removeEventListener("memap-today-next", on);
  }, []);
  useEffect(() => {
    if (activeTab === "cards" && todayNext) { setTodayNext(false); try { localStorage.removeItem("memap_today_next"); } catch { /* fine */ } }
  }, [activeTab, todayNext]);
  useEffect(() => {
    if (activeTab === "patterns") { markGlowSeen("world"); try { localStorage.removeItem("memap_world_next"); } catch { /* fine */ } }
    let live = true;
    const worldNext = () => { try { return localStorage.getItem("memap_world_next") === "1"; } catch { return false; } };
    const check = async () => { const [es, trs] = await Promise.all([getEntries(), getTrackers()]); if (live) setWorldGlow(!calendarOnly(trs) && (glows("world", es.length > 0) || worldNext())); };
    check();
    window.addEventListener("memap-entries-changed", check);
    window.addEventListener("memap-glow-changed", check);
    return () => { live = false; window.removeEventListener("memap-entries-changed", check); window.removeEventListener("memap-glow-changed", check); };
  }, [activeTab]);
  // Her questions open from the Map (her note, Nov 3 2026: in the tab bar
  // they looked like a place she must visit); Back returns there.
  const [questionsFrom, setQuestionsFrom] = useState<Tab>("patterns");
  // opened from the lamb's sheet: Back goes back to it (her note, Nov 14 2026: «я зашла от нее с барашка… надо возвращаться на барашек»)
  const questionsFromYou = useRef(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  // "You": her animal, her questions, Settings, her week and treasures. Opened
  // from a side trip (the session's "See patterns", last week's report), its
  // close takes her back.
  const [youOpen, setYouOpen] = useState(false);
  const youTrip = useRef(false);
  useEffect(() => {
    const open = (e: Event) => { youTrip.current = !!(e as CustomEvent).detail?.trip; setYouOpen(true); };
    window.addEventListener("memap-open-you", open);
    const add = () => setAddModalOpen(true);
    window.addEventListener("memap-add-question", add);
    return () => { window.removeEventListener("memap-open-you", open); window.removeEventListener("memap-add-question", add); };
  }, []);
  // the period calendar: from the avatar's sheet, Settings and Today's question
  const [periodOpen, setPeriodOpen] = useState(false);
  useEffect(() => {
    const open = () => setPeriodOpen(true);
    window.addEventListener("memap-open-period", open);
    return () => window.removeEventListener("memap-open-period", open);
  }, []);
  const closeYou = (back: boolean) => {
    setYouOpen(false);
    const trip = youTrip.current;
    youTrip.current = false;
    if (trip && back) window.dispatchEvent(new Event("memap-trip-done"));
  };
  const [refreshKey, setRefreshKey] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);
  // Report buttons ask the Map to open a sheet straight away (Findings for
  // all questions) instead of landing on the bare globe.
  const [mapOpen, setMapOpen] = useState<"all" | "overview" | "trends" | "signals" | "findings" | null>(null);
  // A side trip (her note, Nov 3 2026: "приложение не всегда возвращает туда,
  // откуда пришла"): a step on Today opens the calendar on the Map, or an
  // island's "Answer now" opens its questions on Today. When that sheet or
  // deck closes ("memap-trip-done"), she goes back, to the same island.
  const [trip, setTrip] = useState<{ back: Tab; to: Tab; island?: string } | null>(null);
  const [mapIsland, setMapIsland] = useState<string | null>(null);
  const tripRef = useRef(trip);
  tripRef.current = trip;
  // Night or day (her night pack, Nov 2 2026): a moon/sun in the header.
  // Pictures are picked per theme as the tabs draw, so this re-render is
  // enough; the tabs are not rebuilt, so she stays where she was (her note,
  // Nov 3 2026: the switch threw the globe back to the flat map).
  const [night, setNight] = useState(() => isNight());
  // the Map tab's Map | Globe switch: on the globe her sky runs behind the header too
  const [mapView, setMapView] = useState(() => { try { return localStorage.getItem("memap_map_view") === "globe" ? "globe" : "map"; } catch { return "map"; } });
  useEffect(() => {
    const sync = (e: Event) => setMapView((e as CustomEvent<string>).detail === "globe" ? "globe" : "map");
    window.addEventListener("memap-map-view", sync);
    return () => window.removeEventListener("memap-map-view", sync);
  }, []);
  // globe only (v81 try): her sky is always behind the World tab
  const onGlobe = activeTab === "patterns" && (mapView === "globe" || true);
  // the other theme's backgrounds load ahead, so a switch has them at once
  useEffect(() => {
    const id = window.setTimeout(() => {
      new Image().src = night ? planetDay : planetNight;
    }, 2000);
    return () => window.clearTimeout(id);
  }, [night]);
  useEffect(() => {
    const sync = () => setNight(isNight());
    window.addEventListener("memap-theme-changed", sync);
    return () => window.removeEventListener("memap-theme-changed", sync);
  }, []);
  useEffect(() => {
    applyTheme(getTheme());
    if (shouldShowTour()) {
      setTourOpen(true);
      return;
    }
    // No auto-open of the evening session on cold launch: it surprised
    // people. Today shows one "Answer tonight's N" button instead.
  }, []);

  // Listen for tab-switch events dispatched by deep components (e.g. the
  // DailySession completion screen's "see my patterns" button).
  useEffect(() => {
    const handler = (e: Event) => {
      const tab = (e as CustomEvent).detail?.tab as Tab | undefined;
      if (tab === "cards" || tab === "patterns" || tab === "questions" || tab === "notes") {
        if (tab === "patterns" && (e as CustomEvent).detail?.open === "all") {
          const section = (e as CustomEvent).detail?.section ?? "findings";
          // her week and treasures live in You: it opens right here
          if (section !== "overview" && section !== "trends" && section !== "signals" && section !== "findings") {
            youTrip.current = false;
            setYouOpen(true);
            return;
          }
          try { localStorage.setItem("memap_patterns_section", section); } catch { /* ignore */ }
          setMapOpen(section === "overview" || section === "trends" || section === "signals" || section === "findings" ? section : "all");
        }
        const from = tabRef.current;
        setTrip((e as CustomEvent).detail?.back && from !== tab ? { back: from, to: tab } : null);
        // a question just added: "See it on the island" (AddTrackerModal)
        const island = (e as CustomEvent).detail?.island as string | undefined;
        if (tab === "patterns" && island) setMapIsland(island);
        setActiveTab(tab);
      }
    };
    window.addEventListener("memap-switch-tab", handler);
    // An island's "Answer now": Today opens its questions (TodayTab reads it on mount).
    const answer = (e: Event) => {
      try { sessionStorage.setItem("memap_answer_now", JSON.stringify((e as CustomEvent).detail ?? {})); } catch { /* Today just opens */ }
      const from = tabRef.current;
      setTrip(from !== "cards" ? { back: from, to: "cards", island: (e as CustomEvent).detail?.island } : null);
      setActiveTab("cards");
    };
    window.addEventListener("memap-answer-now", answer);
    // The sheet or deck of a side trip closed: back to where she was.
    const done = () => {
      const tr = tripRef.current;
      if (!tr) return;
      setTrip(null);
      if (tr.back === "patterns" && tr.island) setMapIsland(tr.island);
      setActiveTab(tr.back);
    };
    window.addEventListener("memap-trip-done", done);
    const questions = (e: Event) => {
      questionsFromYou.current = (e as CustomEvent).detail?.from === "you";
      const from = tabRef.current;
      if (from !== "questions") setQuestionsFrom(from);
      setActiveTab("questions");
    };
    window.addEventListener("memap-open-questions", questions);
    return () => {
      window.removeEventListener("memap-open-questions", questions);
      window.removeEventListener("memap-switch-tab", handler);
      window.removeEventListener("memap-answer-now", answer);
      window.removeEventListener("memap-trip-done", done);
    };
  }, []);
  // Anywhere else she goes, the trip is over.
  useEffect(() => {
    if (trip && activeTab !== trip.to && activeTab !== trip.back) setTrip(null);
  }, [activeTab, trip]);

  const [notesTargetDate, setNotesTargetDate] = useState<string | undefined>();
  const [notesSourceTab, setNotesSourceTab] = useState<Tab | null>(null);
  // When set, the user came to Notes from the play-round Done screen.
  // Notes back button should re-open the play session, not return to the
  // Cards tab. Cleared once the back is taken.
  const [notesFromPlay, setNotesFromPlay] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { date?: string; from?: string } | undefined;
      const date = detail?.date;
      setNotesTargetDate(date);
      setNotesSourceTab((prev) => prev ?? (activeTab !== "notes" ? activeTab : null));
      setNotesFromPlay(detail?.from === "play");
      setActiveTab("notes");
    };
    const cardsHandler = () => setActiveTab("cards");
    window.addEventListener("memap-open-notes", handler);
    window.addEventListener("memap-open-cards", cardsHandler);
    return () => {
      window.removeEventListener("memap-open-notes", handler);
      window.removeEventListener("memap-open-cards", cardsHandler);
    };
  }, [activeTab]);

  const handleNotesBack = () => {
    const target = notesSourceTab ?? "cards";
    const wasPlay = notesFromPlay;
    setNotesSourceTab(null);
    setNotesTargetDate(undefined);
    setNotesFromPlay(false);
    // If the user came from a play round, re-open the play session
    // instead of dropping them on the Cards tab.
    if (wasPlay) {
      setActiveTab("cards");
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("memap-open-session", { detail: { play: true } }));
      }, 0);
      return;
    }
    setActiveTab(target);
  };

  // Floating back-to-top button. One implementation on <main> covers
  // every tab (Today / Patterns / Notes) — each tab is a tall-scrolling
  // list and the user asked for a consistent return-to-top affordance.
  const mainRef = useRef<HTMLElement>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  // Today's picture scrolls with the path and continues the one behind the
  // header; once she scrolls, the header turns frosted over it.
  // (its height was kept in a state nothing read: each change, the first one at every start among them, drew the whole
  // app again; startup profile, Dec 16 2026)
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    // only when it flips: a state write on every scroll frame made the whole app render again each time (Dec 13 2026,
    // the scroll hitch: the most time of any one function while scrolling Today)
    let shown = el.scrollTop > 300;
    const handler = () => { const v = el.scrollTop > 300; if (v === shown) return; shown = v; setShowBackToTop(v); };
    const reset = () => { shown = false; };
    window.addEventListener("memap-back-top-reset", reset);
    el.addEventListener("scroll", handler, { passive: true });
    return () => { el.removeEventListener("scroll", handler); window.removeEventListener("memap-back-top-reset", reset); };
  }, []);
  // Reset scroll + hide the button whenever the active tab changes, so
  // switching tabs always lands the user at the top of the new one. A layout
  // effect, before the first paint; Today then brings her step to the middle
  // (EveningPath, right after this).
  useLayoutEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setShowBackToTop(false);
    window.dispatchEvent(new Event("memap-back-top-reset"));
  }, [activeTab]);
  // Same treatment for sub-section switches inside Patterns — dispatched
  // by PatternsTab.handleSectionChange. Without this, scrolling deep
  // into Signals and then jumping to Overview leaves the user mid-page.
  useEffect(() => {
    const handler = () => {
      mainRef.current?.scrollTo({ top: 0 });
      setShowBackToTop(false);
      window.dispatchEvent(new Event("memap-back-top-reset"));
    };
    window.addEventListener("memap-scroll-main-top", handler);
    return () => window.removeEventListener("memap-scroll-main-top", handler);
  }, []);
  const scrollMainToTop = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleTrackerAdded = () => {
    // Refresh the map, but keep the Add Tracker modal open so the user
    // can add multiple trackers in one go. They close it explicitly
    // via the X button, swipe-down, or backdrop tap.
    setRefreshKey(prev => prev + 1);
  };

  // Her animal stands in the gear's place and opens You (Settings is inside).
  const [avatar, setAvatarPic] = useState<string | null>(() => avatarUrl(getAvatar()));
  useEffect(() => {
    const sync = () => setAvatarPic(avatarUrl(getAvatar()));
    window.addEventListener("memap-avatar-changed", sync);
    return () => window.removeEventListener("memap-avatar-changed", sync);
  }, []);

  // Content fades in under the header and out behind the floating tab bar.
  // On Today the week banner sticks to the top and covers what scrolls.
  const CONTENT_MASK = activeTab === "cards" || activeTab === "notes" || activeTab === "questions"
    ? "linear-gradient(to bottom, transparent 0, #000 28px, #000 calc(100% - 120px), transparent calc(100% - 24px))"
    : "linear-gradient(to bottom, transparent 0, #000 18px, #000 calc(100% - 120px), transparent calc(100% - 24px))";

  return (
    <div className="app-shell h-screen overflow-hidden flex flex-col relative">
      {/* Her sea at dawn behind Today and Notes (Nov 1 2026). Light Aurora
          only (index.css); the Map tab draws its own sea. Fixed: the tab
          content scrolls over it. */}
      {/* Today: her own day/night picture with islands at the edges (Nov 3
          2026), so nothing needs to be scattered on the path. */}
      {/* both skies, the night one fading in over the day one, as on the globe (v134; the App Store session saw
          the night sky fade away after a live change when this was one layer) */}
      {onGlobe && <div aria-hidden="true" className="planet-sky day -z-10" style={{ backgroundImage: `url(${skyDay})` }} />}
      {/* her night sky is shorter than a phone: under it the sky goes on in its own colours, no line (her note, Nov 14 2026:
          zoomed out at night half the screen was flat dark blue, the globe looked set in the sea) */}
      {onGlobe && <div aria-hidden="true" className={`planet-sky night -z-10${night ? " is-on" : ""}`} style={{ backgroundImage: `${NIGHT_SKY_BELOW}, url(${skyNight})` }} />}
      {activeTab !== "patterns" && (
        <div aria-hidden="true" className="memap-sea-bg memap-path-bg pointer-events-none absolute inset-0 -z-10"
          // Today: the open sea of her planet, as on the Map (her note, Nov 4
          // 2026: "сделай фон как на карте"); it stands still ("не надо, чтоб
          // двигался фон"), behind the header too
          // Notes and the questions list too (her note, Nov 5 2026: "в ноутс
          // должен быть такой же фон, как и везде")
          style={{ backgroundImage: `url(${night ? planetNight : planetDay})` }} />
      )}
      {/* Header — slim, single-line. Brand tagline removed to free
          vertical space; the gear icon stays anchored top-right. */}
      <header ref={headerRef} className={`sticky top-0 z-10 px-4 pt-safe-plus-2${activeTab === "patterns" ? " app-head-map" : ""}${onGlobe ? " app-head-clear" : ""}`}>
        <div className="relative pb-2.5">
        {/* Left of the title: Today's flame chip (EveningPath portals it in). */}
        <div id="memap-header-start" className="absolute left-3 bottom-1.5 flex items-center" />
        {/* Today says its day in view here, to VoiceOver only (EveningPath) */}
        <div id="memap-header-center" className="pointer-events-none absolute inset-x-24 bottom-2.5 flex justify-center" />
        {/* "MeMap tracker" with the app icon on every tab, World too (her ask, Dec 16 2026: a screenshot says how to
            find the app); small and quiet, so it is no second title over "Your world" (board 76 A). Today shows its
            day in the week strip's ball, so the mark has the middle there too (Dec 16 2026). */}
        <h1 data-head-brand className="flex h-[1.6rem] items-center justify-center"><BrandMark /></h1>
        <button
          type="button"
          onClick={() => { haptics.soft(); toggleNight(); }}
          aria-label={night ? t("common.dayMode") : t("common.nightMode")}
          className="absolute right-12 bottom-1.5 h-10 w-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        >
          {night ? <Sun className="h-5 w-5" strokeWidth={2} /> : <Moon className="h-5 w-5" strokeWidth={2} />}
        </button>
        <button
          data-coachmark="settings-button"
          onClick={() => { haptics.tap(); setYouOpen(true); }}
          aria-label={t("map.you")}
          className="absolute right-2 bottom-1.5 h-10 w-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
        >
          {avatar ? <img src={avatar} alt="" className="h-8 w-8 rounded-full object-contain" /> : <CircleUser className="h-6 w-6" strokeWidth={1.75} />}
        </button>
        </div>
        {/* Today's seven days (EveningPath portals them in): a row of the header, never over the lamb or the streak */}
        <div id="memap-header-below" />
      </header>

      {/* Main Content
          `pb` accounts for the floating nav bar at the bottom + the
          Play button which protrudes above it (`-top-6`) + iOS home
          indicator. Without enough padding, the last card on a long
          list got tucked under the Play button. We use a generous
          fixed value (10rem = 160px) plus the device's safe-area so
          devices with a tall home indicator still clear the nav. */}
      <main
        ref={mainRef}
        className={activeTab === "patterns" ? "flex-1 min-h-0 overflow-hidden max-w-2xl w-full mx-auto" : `flex-1 min-h-0 overflow-y-auto overscroll-none max-w-2xl w-full mx-auto px-4 py-4${activeTab === "cards" ? " overflow-x-hidden" : ""}`}
        style={activeTab === "patterns" ? undefined : {
          paddingBottom: "calc(7rem + env(safe-area-inset-bottom, 0px))", maskImage: CONTENT_MASK, WebkitMaskImage: CONTENT_MASK,
          // Today: its middle is between the header and the tab bar
          scrollPaddingBottom: activeTab === "cards" ? "calc(5.25rem + env(safe-area-inset-bottom, 0px))" : undefined,
        }}
      >
        {/* one tab's crash stays in that tab: the tab bar keeps working (Dec 2 2026) */}
        <ErrorBoundary variant="section" area={activeTab} resetKey={`${activeTab}-${refreshKey}`}>
        {activeTab === "cards" && (
          <div className="relative">
            <TodayTab key={`cards-${refreshKey}`} />
          </div>
        )}
        {activeTab === "questions" && <TodayTab key={`questions-${refreshKey}`} view="questions" onBack={() => { setActiveTab(questionsFrom); if (questionsFromYou.current) { questionsFromYou.current = false; window.setTimeout(() => setYouOpen(true), 120); } }} />}
        {activeTab === "patterns" && <MapTab key={`patterns-${refreshKey}`} initialOpen={mapOpen} initialIsland={mapIsland} onOpened={() => { setMapOpen(null); setMapIsland(null); }} />}
        {activeTab === "notes" && (
          <NotesTab
            key={`notes-${refreshKey}`}
            targetDate={notesTargetDate}
            onBack={notesSourceTab ? handleNotesBack : undefined}
            backLabel={notesSourceTab === "patterns" ? t("notes.backToPatterns") : notesSourceTab === "cards" ? t("notes.backToToday") : undefined}
          />
        )}
        </ErrorBoundary>
      </main>

      {/* Floating back-to-top — appears once the user has scrolled past
          ~300px in any tab. Stacked above the right-aligned "+" FAB
          (which sits at bottom 6.5rem + h-14, so its top is ~10rem)
          so they don't overlap. On tabs without a "+" FAB the arrow
          ends up a bit higher than strictly needed, which is fine. */}
      {showBackToTop && activeTab !== "cards" && (
        <button
          onClick={scrollMainToTop}
          aria-label="Scroll to top"
          className="fixed right-4 z-20 h-11 w-11 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform animate-fade-in"
          style={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}

      {/* Floating Bottom Navigation. New product direction: the daily
          session is the primary action, so the center button is a giant
          ▶ Play that opens the session. Cards & Patterns are the side
          surfaces. Settings moved to the header cog. */}
      {/* Bottom navigation (1.8.0): three plain labelled tabs. The big
          unlabeled ▶ in the middle is gone; the evening session now
          starts from the "Answer tonight's N" button on Today, and
          notification taps still open it directly (App.tsx). */}
      {/* "Look around": the tour of the real pages, started from the path */}
      <AppTour />
      {/* the day her first link is found: see it happen on her map */}
      <LinkMoment />
      {/* an island reaching its next stage: see it grow on her map */}
      <GrowMoment />
      <WorldBegun />
      <ShareWorld />
      <DoctorReport />
      <PlusHost />
      <WrappedHost />
      {/* the World tab glows once there are answers: a small line over it says so (board F, her pick Nov 15 2026); under
          the tour's dim while a tour runs; gone once the World is opened */}
      {todayNext && activeTab !== "cards" && (
        <button type="button" data-today-next onClick={() => { haptics.tap(); setTrip(null); setActiveTab("cards"); }}
          className="fixed left-5 z-[11] w-fit animate-fade-in rounded-full bg-background px-3.5 py-1.5 text-ms-small font-bold text-[hsl(var(--coin-teal))] shadow-[0_8px_20px_-10px_rgba(16,42,56,0.45)]"
          style={{ bottom: "calc(5.25rem + 6px + env(safe-area-inset-bottom, 0px))" }}>
          {t("tour.todayNext")}
        </button>
      )}
      {worldGlow && activeTab !== "patterns" && (
        <button type="button" data-world-ready onClick={() => { haptics.tap(); setTrip(null); setActiveTab("patterns"); }}
          className="fixed inset-x-0 z-[11] mx-auto w-fit animate-fade-in rounded-full bg-background px-3.5 py-1.5 text-ms-small font-bold text-[hsl(var(--coin-teal))] shadow-[0_8px_20px_-10px_rgba(16,42,56,0.45)]"
          style={{ bottom: "calc(5.25rem + 6px + env(safe-area-inset-bottom, 0px))" }}>
          {t("tour.worldReady")}
        </button>
      )}
      <nav data-tabbar className="fixed bottom-0 left-0 right-0 z-10 pb-safe">
        <div className="max-w-2xl mx-auto px-4">
          <div className="nav-floating grid grid-cols-3 overflow-hidden">
            {([
              { tab: "cards", icon: CalendarDays, label: t("common.today") },
              // the world (her islands on the Map and the Globe), WORLD-BIBLE, Nov 5 2026
              { tab: "patterns", icon: Earth, label: t("common.world") },
              { tab: "notes", icon: NotebookPen, label: t("common.notes") },
            ] as const).map(({ tab, icon: Icon, label }) => (
              <button
                key={tab}
                data-coachmark={tab === "patterns" ? "patterns-tab" : undefined}
                data-tour={`tab-${tab}`}
                onClick={() => {
                  haptics.tap();
                  setTrip(null);
                  setActiveTab(tab);
                  setNotesSourceTab(null);
                  setNotesTargetDate(undefined);
                }}
                aria-current={(activeTab === "questions" ? questionsFrom : activeTab) === tab ? "page" : undefined}
                className={`
                  flex flex-col items-center justify-center py-2.5 px-2 m-1 rounded-[20px] transition-all duration-300 active:scale-90
                  ${(activeTab === "questions" ? questionsFrom : activeTab) === tab ? "text-foreground bg-muted shadow-sm" : "text-muted-foreground hover:text-foreground"}
                  ${tab === "patterns" && worldGlow && activeTab !== "patterns" ? "glow-hint text-foreground" : ""}
                  ${tab === "cards" && todayNext && activeTab !== "cards" ? "glow-hint text-foreground" : ""}
                `}
                data-glow={(tab === "patterns" && worldGlow && activeTab !== "patterns") || (tab === "cards" && todayNext && activeTab !== "cards") ? "" : undefined}
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span className="text-ms-small font-medium">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Add Tracker Modal */}
      <AddTrackerModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onTrackerAdded={handleTrackerAdded}
      />

      <YouSheet open={youOpen} onClose={() => closeYou(true)}
        onQuestions={() => { closeYou(false); window.dispatchEvent(new CustomEvent("memap-open-questions", { detail: { from: "you" } })); }}
        onSettings={() => { closeYou(false); window.setTimeout(() => setSettingsModalOpen(true), 250); }}
        onAddQuestion={() => { closeYou(false); window.setTimeout(() => setAddModalOpen(true), 250); }} />

      <PeriodCalendar open={periodOpen} onClose={() => setPeriodOpen(false)} />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onAddQuestion={() => { setSettingsModalOpen(false); window.setTimeout(() => setAddModalOpen(true), 250); }}
        onStartTour={() => {
          setSettingsModalOpen(false);
          setTourOpen(true);
        }}
        onAppTour={() => {
          // Today's part first; when it ends, the World tab glows and its part runs there (AppTour, MapTab)
          setSettingsModalOpen(false);
          setActiveTab("cards");
          window.setTimeout(() => window.dispatchEvent(new CustomEvent("memap-start-tour", { detail: { part: "today" } })), 450);
        }}
      />

      {/* the old users' onboarding, once, right after "Show me" (Nov 8 2026) */}
      <OldUserTour onDone={() => { setActiveTab("cards"); setRefreshKey((k) => k + 1); }} />

      {/* Onboarding Tour */}
      <OnboardingTour
        open={tourOpen}
        onClose={() => {
          setTourOpen(false);
          setRefreshKey((k) => k + 1);
          // No coach tour after onboarding (1.8.0): the door path makes a
          // first real entry instead, and the screens explain themselves.
          setActiveTab("cards");
        }}
      />

    </div>
  );
};

export default Index;
