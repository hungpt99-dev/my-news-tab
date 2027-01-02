import type { SourcePack } from "../types";
import { allTopicFeedOrigins, topicFeedOriginsForRegion } from "../topicFeeds";
import { vnPack } from "./vn";
import { usPack } from "./us";
import { gbPack } from "./gb";
import { auPack } from "./au";
import { caPack } from "./ca";
import { inPack } from "./in";
import { jpPack } from "./jp";
import { esPack } from "./es";
import { mxPack } from "./mx";
import { dePack } from "./de";
import { frPack } from "./fr";

export const PACKS: SourcePack[] = [
  usPack,
  gbPack,
  auPack,
  caPack,
  inPack,
  vnPack,
  esPack,
  mxPack,
  jpPack,
  dePack,
  frPack,
];

export function getPack(region: string): SourcePack | undefined {
  return PACKS.find((p) => p.region === region);
}

/** All hosts used by direct pack feeds (for optional permission requests). */
export function packOrigins(packs: SourcePack[] = PACKS): string[] {
  const origins = new Set<string>();
  for (const pack of packs) {
    for (const source of pack.sources) {
      try {
        origins.add(`${new URL(source.url).origin}/*`);
      } catch {
        /* skip malformed */
      }
    }
  }
  return [...origins];
}

/** Optional host-permission origins for the direct feeds (pack + topic feeds) of one region. */
export function packOriginsForRegion(region: string): string[] {
  const pack = getPack(region);
  const origins = new Set<string>([
    ...(pack ? packOrigins([pack]) : []),
    ...topicFeedOriginsForRegion(region),
  ]);
  return [...origins];
}

/** Every pack and topic publisher origin declared as an optional host permission. */
export function allFeedOrigins(): string[] {
  return [...new Set([...packOrigins(), ...allTopicFeedOrigins()])];
}
