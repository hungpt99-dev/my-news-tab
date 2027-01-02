import type { SourcePack } from "../types";

export const frPack: SourcePack = {
  region: "FR",
  language: "fr",
  sources: [
    { id: "lemonde", name: "Le Monde", url: "https://www.lemonde.fr/rss/une.xml" },
    { id: "france24", name: "France 24", url: "https://www.france24.com/fr/rss" },
  ],
};
