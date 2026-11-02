import type { Artwork } from "./types";

export function shuffled<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function artworkYear(date: string): number | null {
  const century = date.match(/(\d{1,2})(?:st|nd|rd|th)\s+century/i);
  if (century) {
    return /B\.?C/i.test(date) ? -Number(century[1]) * 100 + 50 : (Number(century[1]) - 1) * 100 + 50;
  }
  const year = date.match(/\b(\d{3,4})\b/);
  if (!year) return null;
  return Number(year[1]) * (/B\.?C/i.test(date) ? -1 : 1);
}

export function orderPuzzle(artworks: Artwork[], level: number): Artwork[] {
  const seen = new Set<number>();
  const pool = shuffled(artworks).filter((artwork) => {
    const year = artworkYear(artwork.date);
    if (year === null || seen.has(year)) return false;
    seen.add(year);
    return true;
  });
  return shuffled(pool.slice(0, level + 3));
}

export function orderCorrect(artworks: Artwork[]): boolean {
  return artworks.every((artwork, index) =>
    index === 0 || artworkYear(artworks[index - 1].date)! <= artworkYear(artwork.date)!);
}

export function connectionPuzzle(artworks: Artwork[]): Artwork[] {
  const groups = new Map<string, Artwork[]>();
  for (const artwork of artworks) {
    groups.set(artwork.domain, [...(groups.get(artwork.domain) || []), artwork]);
  }
  const domains = shuffled([...groups.keys()].filter((domain) => groups.get(domain)!.length >= 4)).slice(0, 4);
  return shuffled(domains.flatMap((domain) => shuffled(groups.get(domain)!).slice(0, 4)));
}

export interface SavedScore { score: number; date: string }

export function readScores(): SavedScore[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem("pathways-scores") || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is SavedScore =>
      typeof item?.score === "number" && Number.isFinite(item.score) && typeof item?.date === "string")
      .sort((a, b) => b.score - a.score).slice(0, 10);
  } catch {
    return [];
  }
}

export function saveScore(score: number): SavedScore[] {
  const scores = [...readScores(), { score, date: new Date().toISOString() }]
    .sort((a, b) => b.score - a.score).slice(0, 10);
  try { localStorage.setItem("pathways-scores", JSON.stringify(scores)); } catch { /* Scores remain visible without storage. */ }
  return scores;
}
