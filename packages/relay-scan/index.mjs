export function extractNeedles(record) {
  const needles = [];
  if (record?.meta?.doi) needles.push(record.meta.doi.toLowerCase());
  if (record?.doi) needles.push(record.doi.toLowerCase());
  for (const p of record?.passages || []) {
    const clean = String(p.text || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (clean.length >= 40) needles.push(clean.slice(0, 48));
  }
  return [...new Set(needles)];
}

export function matchPage(html, needles) {
  const lower = String(html || "").replace(/\s+/g, " ").toLowerCase();
  const matched = needles.filter((n) => lower.includes(n));
  return {
    needlesMatched: matched,
    hasCorrectionNotice: /retracted|correction|updated by source|stet reply/i.test(lower)
  };
}
