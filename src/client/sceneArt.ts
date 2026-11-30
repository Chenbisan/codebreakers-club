// Painted backgrounds (day and night versions), bundled by Vite. Kept out of
// scenes.ts so that module stays importable by tests without asset handling.
import deskDay from "./assets/art/wall-desk-day.webp";
import deskNight from "./assets/art/wall-desk-night.webp";
import doorDay from "./assets/art/wall-door-day.webp";
import doorNight from "./assets/art/wall-door-night.webp";
import loungeDay from "./assets/art/wall-lounge-day.webp";
import loungeNight from "./assets/art/wall-lounge-night.webp";
import windowDay from "./assets/art/wall-window-day.webp";
import windowNight from "./assets/art/wall-window-night.webp";
import titleDay from "./assets/art/title-day.webp";
import titleNight from "./assets/art/title-night.webp";

export interface DayNight {
  day: string;
  night: string;
}

export const SCENE_ART: Record<string, DayNight> = {
  door: { day: doorDay, night: doorNight },
  desk: { day: deskDay, night: deskNight },
  window: { day: windowDay, night: windowNight },
  lounge: { day: loungeDay, night: loungeNight },
};

export const TITLE_ART: DayNight = { day: titleDay, night: titleNight };
