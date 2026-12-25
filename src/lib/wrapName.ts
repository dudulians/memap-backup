// The name of a recap's year or month: "2026", "November", and "November 2025" once that year is over.
import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { getLanguage } from "@/lib/i18n";
import type { WrapPeriod } from "@/lib/wrapped";

export const monthName = (p: WrapPeriod): string => {
  const locale = getLanguage() === "ru" ? ru : undefined;
  return format(new Date(+p.slice(0, 4), +p.slice(5, 7) - 1, 1), "LLLL", { locale });
};
export const wrapName = (p: WrapPeriod): string =>
  p.length === 4 ? p : monthName(p) + (+p.slice(0, 4) === new Date().getFullYear() ? "" : ` ${p.slice(0, 4)}`);
