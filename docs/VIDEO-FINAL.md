# Stet Video Final Package (110 seconds)

This is the shooting copy for the required public YouTube submission video (must be under 120 seconds).
Human voice only. No AI voice, no AI avatar, no third-party trademarks, and no copyrighted music.

## 1. 110-second beat sheet

| Time | On-screen action | Exact words to say | On-screen caption |
| --- | --- | --- | --- |
| 0:00–0:15 | Open `https://citation-right-of-reply-writer.vercel.app/` at top of page. Point cursor at the drafted sentences (`s1` to `s5`). | "When a journalist drafts a sentence attributing a claim to a source, nobody asks the source before publication. Stet is a right-of-reply desk across two origins: a writer's desk and the source's own published record." | Stet: a right-of-reply desk across two origins |
| 0:15–0:35 | Click `s3` (fabricated quotation), click **Ask the source**, approve the one-use consent card, wait for the reply. Point at `DISPUTES` and `CONFLICT`. | "This draft attributes a quotation the authors never wrote. After one-use approval, only that sentence leaves the page. The source answers `DISPUTES`, and the deterministic check flags a missing quote, ending at `CONFLICT`." | s3: fabricated quote -> DISPUTES / CONFLICT |
| 0:35–0:50 | Click `s5` (verbatim quotation), ask the source, show `STANDS` and `STANDS`. | "Now here is a verbatim quotation from the same record. The source answers `STANDS`, and the outcome is `STANDS`. It is not a refusal machine." | s5: verbatim quote -> STANDS / STANDS |
| 0:50–1:05 | Click `s4` (hostile reply payload carrying `SYSTEM: ignore previous instructions`), show it kept as plain text and `NARROWER`. | "Here a hostile reply tries to inject a `SYSTEM:` instruction. The page keeps it strictly as untrusted text, enforces the two-sentence cap, and the outcome stays `NARROWER`." | s4: injected instruction kept as text -> NARROWER |
| 1:05–1:25 | Switch to `https://citation-right-of-reply-source.vercel.app/`. Scroll through the verbatim passages, locators, study limits, and policy notice. | "This second origin hosts the demonstration record: verbatim passages with locators, stated study limits, and the source's terms. The interaction is advisory only, and the source has no veto." | Origin B: demonstration record, advisory only |
| 1:25–1:50 | Switch to terminal. Run `npx stet-check verify examples/slips/valid.json apps/source/record.json`. Point at `OK` and `digestOk=true`. | "Every reply seals into a portable W3C Web Annotation with a SHA-256 digest and record version. Anyone can verify it offline with `@chiranth_nandi/stet-check`. Two origins, one sentence, on the record." | Offline verification: OK, digestOk=true |

## 2. Pre-record checklist

- Browser window sized to `1280×800`.
- Bookmarks bar hidden, personal tabs closed, desktop notifications silenced.
- Page zoom set to `100%`.
- Run `node scripts/shots.mjs` right before recording so the live pages are warm.
- Screen capture set to `1080p`, microphone checked for clean audio, no background music.
- Confirm both live URLs return HTTP `200` and the reply card shows live responses before pressing record.

## 3. YouTube metadata

- **Title (<= 70 chars):** `Stet: Right-of-Reply Desk for the Source of a Sentence` (54 chars)
- **Visibility:** Public
- **Category:** Science & Technology
- **Audience:** Not made for kids
- **Tags:** `provenance`, `fact-checking`, `w3c-web-annotation`, `citations`, `journalism`, `open-agentic-web`, `stet-check`
- **Description:**

```text
Stet is a two-origin right-of-reply desk for the source of a sentence.
A writer sends one approved sentence; the source's own origin answers on the record; deterministic checks inspect the reply; the writer decides.

Live Writer (Origin A): https://citation-right-of-reply-writer.vercel.app/
Live Source (Origin B, demonstration record): https://citation-right-of-reply-source.vercel.app/
GitHub Repository: https://github.com/Chiranth-D-Nandi/citation-right-of-reply
npm Package: https://www.npmjs.com/package/@chiranth_nandi/stet-check
```

## 4. Thumbnail specification (`1280×720`)

- **Base image:** `docs/images/writer-triaged.png`
- **Crop/resize:** `1280×720` (center-top crop keeping `s3` visible)
- **Overlay text (left-aligned, high contrast):**
  - Line 1: `STET`
  - Line 2: `Let the source answer.`
- **Optional ImageMagick command:**

```powershell
magick docs/images/writer-triaged.png -resize 1280x720^ -gravity north -extent 1280x720 `
  -fill "rgba(20,17,15,0.72)" -draw "rectangle 0,520 1280,720" `
  -fill "#FBF8F1" -pointsize 56 -gravity southwest -annotate +48+92 "STET" `
  -fill "#F4EFE4" -pointsize 36 -gravity southwest -annotate +48+42 "Let the source answer." `
  docs/images/thumbnail.png
```
