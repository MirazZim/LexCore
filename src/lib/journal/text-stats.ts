// Simple numbers about a page, for the growth page and Deep Write. Pure.

import type { TextStats } from './types';

// Words that show someone making sense of things (causes and realisations).
const INSIGHT = /\b(because|cause|caused|reason|therefore|hence|reali[sz]e|reali[sz]ed|understand|understood|learn|learned|learnt|know|knew|think|thought|notice|noticed|meaning|means)\b/gi;

export function stripBrackets(text: string): string {
  return text.replace(/\[[^\]]*\]/g, ' ');
}

export function countWords(text: string): number {
  return (stripBrackets(text).match(/[A-Za-z']+/g) ?? []).length;
}

export function textStats(body: string): TextStats {
  const text = stripBrackets(body);
  const words = (text.match(/[A-Za-z']+/g) ?? []).map(w => w.toLowerCase());
  const unique = new Set(words).size;
  const lens = text
    .split(/[.!?]+|\n+/)
    .map(s => (s.match(/[A-Za-z']+/g) ?? []).length)
    .filter(n => n > 0);
  const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
  const spread = lens.length
    ? Math.sqrt(lens.reduce((a, n) => a + (n - avg) ** 2, 0) / lens.length)
    : 0;
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    words: words.length,
    uniqueWords: unique,
    uniqueRatio: words.length ? round(unique / words.length) : 0,
    sentences: lens.length,
    avgSentenceLen: round(avg),
    sentenceLenSpread: round(spread),
    insightWords: (text.match(INSIGHT) ?? []).length,
  };
}
