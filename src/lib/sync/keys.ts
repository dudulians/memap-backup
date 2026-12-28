// iCloud sync (her decision, Dec 2 2026): which localStorage keys are HER data and travel through her own iCloud,
// and which are this device's own screen state and stay here.
//
// Rule of thumb: what she wrote, answered, chose or earned syncs; what only says "this screen was already shown on
// this phone" does not. A key that is in neither list stays on the device (new keys are local until added here).
//
// Kinds (how two devices' copies are merged, src/lib/sync/engine.ts):
//   list     — a JSON array of records; merged record by record (id below), the newest edit wins, a deletion is
//              remembered (tombstone) so it never comes back
//   map      — a JSON object; merged key by key the same way
//   set      — a JSON array of strings; the union (nothing is ever taken out by sync)
//   value    — one stored string; the newest edit wins, removing it is remembered too
//   earliest — one date/time string; the earliest wins (when she started), never removed by sync

export type SyncKind = "list" | "map" | "set" | "value" | "earliest";

export interface SyncKey {
  key: string;
  kind: SyncKind;
  /** list only: a record's identity */
  id?: (item: Record<string, unknown>) => string;
}

const byId = (x: Record<string, unknown>) => (x && x.id != null ? String(x.id) : "");

export const SYNC_KEYS: SyncKey[] = [
  // her questions, answers and words
  { key: "memap_trackers", kind: "list", id: byId },
  // one answer per question per day: two phones answering the same evening make one answer, the newer
  { key: "memap_entries", kind: "list", id: (e) => (e && e.trackerId != null && e.date != null ? `${e.trackerId}|${e.date}` : "") },
  { key: "memap_notes", kind: "list", id: byId },
  { key: "memap_hunches", kind: "list", id: byId },
  { key: "memap_experiments", kind: "list", id: byId },
  { key: "memap_actions_done", kind: "list", id: byId },
  { key: "memap_islands", kind: "list", id: byId },
  // her journey: tasks done, week chests, treasures and where they stand, home steps, "What comes first?" answers
  { key: "memap_path_tasks", kind: "map" },
  { key: "memap_week_chests", kind: "map" },
  { key: "memap_treasures", kind: "map" },
  { key: "memap_treasure_islands", kind: "map" },
  { key: "memap_home_steps", kind: "map" },
  { key: "memap_link_order", kind: "map" },
  // links she has opened (Seen marks) and rule changes already applied to her questions (so a new phone never
  // applies them a second time)
  { key: "memap_links_seen", kind: "set" },
  // early findings already told (src/lib/earlyFinding.ts): a new phone doesn't tell them again as new
  { key: "memap_findings_shown", kind: "set" },
  { key: "memap_rule_moves", kind: "set" },
  // days before her start she filled in later, from paper or memory (src/lib/earlierDays.ts): kept out of the flame
  // on every phone (the answers themselves are in memap_entries)
  { key: "memap_earlier_days", kind: "set" },
  // the last day of the period marked as ended (src/lib/periodMark.ts); its days are answers in memap_entries
  { key: "memap_period_ended", kind: "value" },
  // "Not yet" to "Did your period start?": the other phone is quiet too
  { key: "memap_period_notyet", kind: "value" },
  // when she started
  { key: "memap_path_start", kind: "earliest" },
  { key: "memap_onboarded_at", kind: "earliest" },
  { key: "memap_trial_started", kind: "earliest" },
  // her first door, onboarding done, her choices and settings
  { key: "memap_door", kind: "value" },
  { key: "memap_interview", kind: "value" },
  { key: "memap_tour_seen", kind: "value" }, // = onboarding finished (Index shows onboarding without it)
  { key: "memap_language", kind: "value" },
  { key: "memap_language_chosen", kind: "value" },
  { key: "memap_ui", kind: "value" },
  { key: "memap_ui_new_since", kind: "value" },
  { key: "memap_upgrade_invite", kind: "value" },
  { key: "memap_avatar", kind: "value" },
  { key: "memap_avatar_none", kind: "value" },
  { key: "memap_avatar_malu", kind: "value" },
  { key: "memap_notification_enabled", kind: "value" },
  { key: "memap_notification_time", kind: "value" },
  { key: "memap_session_settings", kind: "value" },
  { key: "memap_show_sensitive", kind: "value" },
  { key: "memap_colorblind", kind: "value" },
  { key: "memap_playful", kind: "value" },
  { key: "memap_playful_asked", kind: "value" },
  { key: "memap_report_off", kind: "value" },
  { key: "memap_unload_sound", kind: "value" },
  // one-time changes already made to her data (run again on a new phone they could change it twice)
  { key: "memap_removed_flowers", kind: "value" },
  { key: "memap_try_time_fixed", kind: "value" },
  { key: "memap_actions_done_filled", kind: "value" },
];

export const SYNC_KEY_SET = new Set(SYNC_KEYS.map((k) => k.key));

/** This device's screen state that is NOT merged, but goes along in the iCloud copy so a brand-new phone that is
 *  restored from it does not show every tour and glow again. Used only when an empty phone is restored. */
export const RESTORE_ONLY_KEYS = [
  "memap_tour_completed", "memap_tour_world", "memap_tour_today", "memap_old_tour_done", "memap_glow_seen",
  "memap_tips_seen", "memap_examples_seen", "memap_discover_seen", "memap_first_question_seen", "memap_coachmark_seen",
  "memap_first_link_seen", "memap_links_known", "memap_treasures_seen", "memap_grew_seen", "memap_grow_seen",
  "memap_bridges_seen", "memap_bridge_tip", "memap_globe_turned", "memap_unload_intro", "memap_first_swipe_seen",
  "memap_added_own_tracker", "memap_add_tracker_tour_seen", "memap_custom_tour_seen", "memap_patterns_tour_seen",
  "memap_remind_asked", "memap_rating_asked_at", "memap_theme", "memap_map_view",
];

/** Kept on this device only, never in iCloud (for the record; anything not in SYNC_KEYS is local anyway):
 *  tours and glows (above), card dismissals and daily markers (memap_ideas_dismissed, memap_notif_banner_dismissed,
 *  memap_fill_card_hidden, memap_report_tip_days, memap_hunch_day, memap_fill_day, memap_path_added,
 *  memap_added_merge, memap_act_seen, memap_observe_tip, memap_malu_tip, memap_reasons_asked, memap_links_seen_day,
 *  memap_links_run_day, memap_links_lit, memap_unload_played, memap_unload_days, memap_unload_pace), where the
 *  screens were left (memap_open_tab, memap_patterns_section, memap_links_view, memap_world_next, memap_today_next,
 *  memap_old_tour), the theme (light/dark per device), analytics and crash ids (memap_first_open, memap_cohort,
 *  memap_last_active, memap_source, memap_ab_onb*, memap_sentry_install_verified, memap_ad_source, memap_ad_tries),
 *  reminder bookkeeping
 *  (memap_notified_cycles, memap_threshold_alerts), owner tools (memap_demo_unlocked) and the sync's own
 *  bookkeeping (memap_sync_*). */
export const SYNC_OWN_KEYS = ["memap_sync_ledger", "memap_sync_reset", "memap_sync_paused"];
