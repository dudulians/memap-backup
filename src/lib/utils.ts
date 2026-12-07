import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// text-ms-* are the app's four text sizes (tailwind.config.ts). Without this, twMerge reads them as text colours and
// drops one of them next to a real colour such as text-muted-foreground.
const twMerge = extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: ["ms-title", "ms-lead", "ms-main", "ms-small"] }] } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
