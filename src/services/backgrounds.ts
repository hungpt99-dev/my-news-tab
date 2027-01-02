// Bundled local backgrounds (no remote requests). Keep this list in sync with public/backgrounds.
export const BUILTIN_BACKGROUNDS = [
  "/backgrounds/city.jpg",
  "/backgrounds/beach.jpg",
  "/backgrounds/forest-rain.jpg",
  "/backgrounds/lion.jpg",
  "/backgrounds/stones.jpg",
  "/backgrounds/aurora.svg",
  "/backgrounds/forest.svg",
  "/backgrounds/midnight.svg",
  "/backgrounds/slate.svg",
  "/backgrounds/sunset.svg",
  "/backgrounds/violet.svg",
];

export const DEFAULT_BACKGROUND = BUILTIN_BACKGROUNDS[0];

/** Pick a background different from `exclude` (the current image) when possible. */
export function randomBackground(exclude?: string): string {
  const pool = exclude ? BUILTIN_BACKGROUNDS.filter((b) => b !== exclude) : BUILTIN_BACKGROUNDS;
  const choices = pool.length > 0 ? pool : BUILTIN_BACKGROUNDS;
  return choices[Math.floor(Math.random() * choices.length)];
}
