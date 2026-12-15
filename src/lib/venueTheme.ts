import type { VenueName } from "../data/menu";

export interface VenueVisualTheme {
  pillClass: string;
  cardSelectedClass: string;
  overlayGradient: string;
  dotColor: string;
  tagBg: string;
}

const VENUE_THEMES: Record<VenueName, VenueVisualTheme> = {
  CANTEEN: {
    pillClass: "bg-amber-100 text-amber-900 border-amber-200/80",
    cardSelectedClass: "border-orange-500 ring-2 ring-orange-400/30 shadow-md",
    overlayGradient: "from-orange-950/80 via-amber-900/25 to-transparent",
    dotColor: "#EA580C",
    tagBg: "bg-orange-500 text-white",
  },
  "URBO coffee": {
    pillClass: "bg-orange-100 text-amber-950 border-orange-200/80",
    cardSelectedClass: "border-amber-700 ring-2 ring-amber-600/30 shadow-md",
    overlayGradient: "from-[#3B1F11]/85 via-amber-950/30 to-transparent",
    dotColor: "#B45309",
    tagBg: "bg-amber-700 text-white",
  },
  YoGood: {
    pillClass: "bg-pink-100 text-pink-800 border-pink-200/80",
    cardSelectedClass: "border-pink-500 ring-2 ring-pink-400/30 shadow-md",
    overlayGradient: "from-rose-950/80 via-pink-800/25 to-transparent",
    dotColor: "#E11D74",
    tagBg: "bg-pink-600 text-white",
  },
  WeDrink: {
    pillClass: "bg-teal-100 text-teal-800 border-teal-200/80",
    cardSelectedClass: "border-teal-500 ring-2 ring-teal-400/30 shadow-md",
    overlayGradient: "from-teal-950/80 via-teal-800/25 to-transparent",
    dotColor: "#0D9488",
    tagBg: "bg-teal-600 text-white",
  },
};

export function getVenueTheme(venue: VenueName): VenueVisualTheme {
  return VENUE_THEMES[venue];
}
