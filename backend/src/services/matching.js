const words = value => String(value || '').toLowerCase()
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(x => x.length > 1);
function similarity(a,b) {
  const A = new Set(words(a)), B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  const common = [...A].filter(x => B.has(x)).length;
  return common / new Set([...A,...B]).size;
}
export function matchScore(a,b) {
  if (a.type === b.type || a.category !== b.category) return 0;
  const score = similarity(a.title,b.title)*0.45 +
    similarity(a.description,b.description)*0.35 +
    similarity(a.location,b.location)*0.20;
  return Math.round(score*100);
}
