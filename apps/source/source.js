class SourceStore {
  constructor() {
    this.record = null;
    this.slug = "exaggeration";
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      try { fn(this); } catch { /* ignore */ }
    }
  }

  async load(slug = "exaggeration") {
    this.slug = slug;
    const url = slug === "exaggeration" ? "./record.json" : `./records/${slug}/record.json`;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.record = await res.json();
    } catch {
      const fb = await fetch("./records/exaggeration/record.json", { cache: "no-store" });
      if (fb.ok) this.record = await fb.json();
    }
    this.emit();
    return this.record;
  }

  findPassages(query = "") {
    const rec = this.record;
    if (!rec) return { ok: false, reason: "No record loaded." };
    const q = String(query || "").toLowerCase().trim();
    const published = (rec.passages || []).filter((p) => !p.withdrawn);
    if (!q) {
      return { ok: true, version: rec.version, status: rec.status, passages: published };
    }
    const words = q.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    const scored = published
      .map((p) => {
        const lower = p.text.toLowerCase();
        const hits = words.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
        return { p, hits };
      })
      .sort((a, b) => b.hits - a.hits);
    const best = scored.filter((x) => x.hits > 0).map((x) => x.p);
    return {
      ok: true,
      version: rec.version,
      status: rec.status,
      notice: rec.notice || "",
      passages: best.length ? best : published
    };
  }

  getLimits() {
    const rec = this.record;
    if (!rec) return { ok: false, reason: "No record loaded." };
    return {
      ok: true,
      version: rec.version,
      status: rec.status,
      design: rec.design,
      population: rec.population,
      limits: rec.limits || []
    };
  }

  simulateCorrection() {
    if (!this.record) return;
    const next = Number(this.record.version || 0) + 1;
    const today = new Date().toISOString().slice(0, 10);
    this.record.version = next;
    this.record.status = "corrected";
    this.record.notice = `Simulated correction v${next} (${today}): passage p1 revised from 40% to 35% exaggerated advice. Re-check any slip pinned to an earlier version.`;
    if (this.record.passages?.[0]) {
      this.record.passages[0].text = this.record.passages[0].text.replace(/\b40%\b/, "35%");
    }
    this.record.changelog = Array.isArray(this.record.changelog) ? this.record.changelog : [];
    this.record.changelog.push({ version: next, date: today, change: this.record.notice });
    this.emit();
  }
}

export const Source = new SourceStore();
