// Bundled local backgrounds (keyless). "Change background" rotates through the pool.
const BACKGROUNDS = [
  "/backgrounds/city.jpg",
  "/backgrounds/beach.jpg",
  "/backgrounds/forest-rain.jpg",
  "/backgrounds/lion.jpg",
  "/backgrounds/stones.jpg",
];

/** Pick a background different from `exclude` (the current image) when possible. */
export function randomBackground(exclude?: string): string {
  const pool = exclude ? BACKGROUNDS.filter((b) => b !== exclude) : BACKGROUNDS;
  const choices = pool.length > 0 ? pool : BACKGROUNDS;
  return choices[Math.floor(Math.random() * choices.length)];
}
