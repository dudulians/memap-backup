/**
 * "MeMap tracker" with the app icon, on every screen (her asks, Dec 16 2026): a screenshot posted in comments
 * says how to find the app. "MeMap" alone is not found in the App Store; "MeMap tracker" is first in the US,
 * UK, UAE and Russia (store search, Dec 16 2026), so these are the words, the same in every language.
 * Today, World and Notes have it in the middle of the header, a page (FullPage) top right.
 */
import mark from "@/assets/memap-mark.webp";
import { cn } from "@/lib/utils";

export const BRAND_WORDS = "MeMap tracker";

export const BrandMark = ({ className }: { className?: string }) => (
  <span data-brand className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-ms-small font-bold leading-none tracking-tight text-muted-foreground", className)}>
    <img src={mark} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 rounded-[5px]" />
    {BRAND_WORDS}
  </span>
);
