// The picture on the Wrapped's link card: the thing the link is about, in the map's own painted style (sheet made
// Dec 25 2026). A question without a picture of its own shows its island.
import type { Tracker } from "@/types/tracker";
import { wordsIdOf } from "@/lib/answerPhrases";
import { islandOf } from "@/lib/islands";
import { art, artOf } from "@/lib/globeArt";

const files = import.meta.glob("@/assets/wrapped/*.webp", { eager: true, import: "default" }) as Record<string, string>;
const own = new Map(Object.entries(files).map(([p, url]) => [p.split("/").pop()!.replace(".webp", ""), url]));
const maps = import.meta.glob("@/assets/map/{airplane,art_easel,books,camera,cloud_large,house,moon_and_stars,rainbow,sun,thunder_cloud,travel_suitcase,zen_stones}.webp", { eager: true, import: "default" }) as Record<string, string>;
const map = new Map(Object.entries(maps).map(([p, url]) => [p.split("/").pop()!.replace(".webp", ""), url]));

const PICTURES: Record<string, string[]> = {
  coffee: ["coffee-late"],
  wine: ["drank-alcohol", "alcohol-3-plus", "trending-alcohol"],
  dumbbells: ["exercised", "trained-hard", "stretched", "felt-recovered", "child-physical-activity"],
  phone: ["screen-time-long", "doomscrolled-news", "phone-free-morning", "screens-before-bed", "compared-on-social", "envied-on-social", "stalked-ex", "rewatched-stories", "deleted-own-post", "gaming-streams-2h", "child-too-much-screen"],
  cupcake: ["ate-sweets"],
  pillow: ["slept-enough", "napped", "felt-fatigued", "had-energy", "felt-drained-all-day", "parent-slept-poorly", "child-slept-poorly"],
  water: ["drank-water"],
  burger: ["ate-fast-food", "ordered-delivery"],
  hearts: ["felt-close-to-partner", "good-time-together", "partner-complimented-me", "flirted"],
  mugs: ["saw-friends", "called-parent", "called-someone-back-home", "talked-to-fellow-expats"],
  puppy: ["petted-an-animal", "talked-to-pet", "pet-playful", "wanted-pet"],
  alarm: ["no-snooze", "procrastinated", "long-commute"],
  laptop: ["burned-out-after-work", "didnt-want-to-work", "worked-overtime", "felt-fulfilled-at-work", "wanted-leave-job", "focus-hour"],
  teddy: ["quality-time-kid", "yelled-at-kid", "felt-bad-parent", "ran-out-of-patience", "felt-overwhelmed-parenting", "child-bright-moment", "child-meltdown"],
  bag: ["impulse-spending", "bought-on-sale", "stayed-on-budget"],
  soup: ["cooked-myself", "ate-by-2pm", "ate-late", "ate-vegetables"],
  sun: ["outside-30min", "saw-daylight", "walked-a-lot"],
  moon_and_stars: ["bed-before-midnight", "woke-at-night"],
  books: ["read-book", "studied-language", "learned-something-new", "watched-course-lecture", "studied-local-language"],
  art_easel: ["did-creative-work", "hobby-time"],
  zen_stones: ["meditated", "felt-calm", "calm-day", "time-for-myself"],
  rainbow: ["felt-happy", "laughed-uncontrollably", "felt-grateful", "felt-proud-today"],
  thunder_cloud: ["felt-stressed", "headache", "migraine", "felt-anxious", "felt-angry", "argued-with-partner"],
  cloud_large: ["cried-today", "felt-lonely", "felt-depressed"],
  house: ["isolated-at-home", "home-was-tidy", "skipped-cleaning"],
  travel_suitcase: ["missed-home-country", "thought-about-going-back", "thought-about-emigrating"],
};
const byId = new Map(Object.entries(PICTURES).flatMap(([pic, ids]) => ids.map((id) => [id, pic] as const)));

export const wrapPicture = (q: Tracker): string => {
  const pic = byId.get(wordsIdOf(q) ?? "");
  return (pic && (own.get(pic) ?? map.get(pic))) || art(artOf(islandOf(q), 99), false) || art("06_snow_peak", false);
};
