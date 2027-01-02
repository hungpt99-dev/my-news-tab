import type { SourcePack } from "../types";

/** Mexico has no verified stable direct RSS endpoint; Google News es-MX fills the pack. */
export const mxPack: SourcePack = {
  region: "MX",
  language: "es",
  sources: [],
};
