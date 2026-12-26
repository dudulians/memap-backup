// The picture on the Wrapped's link card: the thing the link is about, in the map's own painted style (sheet made
// Dec 25 2026). A question without a picture of its own shows its island.
import type { Tracker } from "@/types/tracker";
import { wordsIdOf } from "@/lib/answerPhrases";
import { islandOf } from "@/lib/islands";
import { art, artOf } from "@/lib/globeArt";

const files = import.meta.glob("@/assets/wrapped/*.webp", { eager: true, import: "default" }) as Record<string, string>;
const own = new Map(Object.entries(files).map(([p, url]) => [p.split("/").pop()!.replace(".webp", ""), url]));
const maps = import.meta.glob("@/assets/map/{airplane,art_easel,books,camera,cloud_large,house,moon_and_stars,rainbow,sun,thunder_cloud,travel_suitcase,wooden_signpost,zen_stones}.webp", { eager: true, import: "default" }) as Record<string, string>;
const map = new Map(Object.entries(maps).map(([p, url]) => [p.split("/").pop()!.replace(".webp", ""), url]));

const PICTURES: Record<string, string[]> = {
  coffee: ["coffee-late", "caffeine-4-plus", "less-caffeine-than-usual"],
  wine: ["drank-alcohol", "alcohol-3-plus", "trending-alcohol"],
  dumbbells: ["exercised", "trained-hard", "stretched", "felt-recovered", "child-physical-activity", "strength-training", "pelvic-floor-exercises"],
  phone: ["screen-time-long", "doomscrolled-news", "phone-free-morning", "screens-before-bed", "compared-on-social", "envied-on-social", "stalked-ex", "rewatched-stories", "deleted-own-post", "gaming-streams-2h", "child-too-much-screen", "social-media-hour", "phones-together", "didnt-like-friend-post", "deleted-message", "screenshotted-chat", "liked-my-selfie"],
  cupcake: ["ate-sweets"],
  pillow: ["slept-enough", "napped", "felt-fatigued", "had-energy", "felt-drained-all-day", "parent-slept-poorly", "child-slept-poorly", "slow-to-fall-asleep", "woke-too-early", "racing-thoughts-in-bed", "snored-or-gasped", "sick-day", "pet-restless-night"],
  water: ["drank-water"],
  burger: ["ate-fast-food", "ordered-delivery"],
  hearts: ["felt-close-to-partner", "good-time-together", "partner-complimented-me", "flirted", "had-sex", "apologized-first", "thought-about-someone-else"],
  mugs: ["saw-friends", "called-parent", "called-someone-back-home", "talked-to-fellow-expats", "deep-conversation", "complimented-stranger", "felt-understood", "locals-were-warm", "kids-reached-out", "parent-good-mood"],
  puppy: ["petted-an-animal", "talked-to-pet", "pet-playful", "wanted-pet", "pet-limped", "pet-skipped-food", "pet-low-energy", "pet-stomach-upset", "pet-anxious"],
  alarm: ["no-snooze", "procrastinated", "long-commute", "same-wake-time", "transport-issue", "many-interruptions", "kept-morning-promise"],
  laptop: ["burned-out-after-work", "didnt-want-to-work", "worked-overtime", "felt-fulfilled-at-work", "wanted-leave-job", "focus-hour", "switched-off-from-work", "boss-was-difficult", "conflict-with-colleague", "got-recognition", "main-thing-done", "thought-career-change", "in-flow"],
  teddy: ["quality-time-kid", "yelled-at-kid", "felt-bad-parent", "ran-out-of-patience", "felt-overwhelmed-parenting", "child-bright-moment", "child-meltdown", "got-help-with-kids", "bedtime-battle", "child-refused-food", "child-sick-symptoms", "wanted-child"],
  bag: ["impulse-spending", "bought-on-sale", "stayed-on-budget", "money-worry", "financial-issue", "paid-to-skip-effort"],
  soup: ["cooked-myself", "ate-by-2pm", "ate-late", "ate-vegetables", "ate-by-fridge", "skipped-meal", "missed-familiar-food", "tried-local-food"],
  sun: ["outside-30min", "saw-daylight", "walked-a-lot", "time-in-nature", "hot-day", "climate-drained-me", "missed-familiar-weather"],
  moon_and_stars: ["bed-before-midnight", "woke-at-night"],
  books: ["read-book", "studied-language", "learned-something-new", "watched-course-lecture", "studied-local-language", "wanted-learn-new", "practiced-skill", "listened-podcast", "spoke-local-language", "didnt-understand-locals", "couldnt-express-self", "language-progress"],
  art_easel: ["did-creative-work", "hobby-time"],
  zen_stones: ["meditated", "felt-calm", "calm-day", "time-for-myself", "let-it-pass"],
  rainbow: ["felt-happy", "laughed-uncontrollably", "felt-grateful", "felt-proud-today", "danced-or-sang-alone", "happy-with-the-move"],
  thunder_cloud: ["felt-stressed", "headache", "migraine", "felt-anxious", "felt-angry", "argued-with-partner", "snapped-at-loved-ones", "partner-irritated-me", "toxic-friend", "criticized-by-close", "parent-pressured", "panic-attack", "headache-stopped-me", "early-migraine-signs", "heard-bad-news"],
  cloud_large: ["cried-today", "felt-lonely", "felt-depressed", "cried-from-something-small", "felt-useless", "lost-interest", "felt-lonely-with-partner", "missed-ex", "weather-change"],
  house: ["isolated-at-home", "home-was-tidy", "skipped-cleaning", "noisy-neighbors", "construction-nearby", "unfair-chores", "internet-down", "felt-settled-in"],
  travel_suitcase: ["missed-home-country", "thought-about-going-back", "thought-about-emigrating", "travel-or-night-away", "thought-third-country", "felt-foreigner", "dealt-with-paperwork", "local-institution-contact"],
  hotwater: ["period-day", "period-symptoms", "pms-signs", "heavy-flow-day", "breast-tender"],
  plasters: ["back-or-neck-pain", "neck-pain", "joint-pain", "jaw-sore-morning"],
  tea: ["stomach-issues", "felt-nauseous", "heartburn", "bloated"],
  pills: ["took-meds", "took-painkiller", "pill-free-day", "medicine-change", "sleep-aid", "parent-took-meds"],
  ashtray: ["smoked"],
  hookah: ["smoked-hookah"],
  armchair: ["parent-confused", "parent-skipped-meal", "parent-stumbled", "parent-pain"],
  paper: ["pooped-today", "hard-to-poop", "loose-stool", "piles-bothered", "night-pee-2-plus", "bladder-leak", "bladder-urgency", "pee-burning"],
  fan: ["hot-flushes", "night-sweats", "sweated-a-lot"],
  cream: ["breakout", "skin-allergy"],
  watch: ["heart-palpitations"],
  glasses: ["eye-strain"],
  mittens: ["fingers-white-cold"],
  headphones: ["looped-one-song"],
  tshirt: ["wore-same-shirt"],
  mirror: ["felt-not-like-others", "scolded-myself"],
  top: ["dizzy"],
  bell: ["tinnitus-louder"],
  yarn: ["kept-going-over-it"],
  battery: ["drained-by-someone", "said-yes-when-meant-no"],
  wooden_signpost: ["wanted-life-change", "thought-about-leaving", "thought-divorce"],
};
const byId = new Map(Object.entries(PICTURES).flatMap(([pic, ids]) => ids.map((id) => [id, pic] as const)));

export const wrapPicture = (q: Tracker): string => {
  const pic = byId.get(wordsIdOf(q) ?? "");
  return (pic && (own.get(pic) ?? map.get(pic))) || art(artOf(islandOf(q), 99), false) || art("06_snow_peak", false);
};
