# QR Code X-Ray: what to know

An interactive educational site about QR codes, live at https://kolya-t.github.io/QR-Code-X-Ray/. Talk to the owner in Russian, informally. `README.md` describes how the code is organized.

## Agreements

- **Reader:** about 18, no background needed. Clear on the first read but not childish. Plain words come first. Terms, formulas and exact values are always visible but set apart: an “Engineering details” frame or a monospaced line (`src/components/Engineering.tsx`). They hold only what the main text does not say.
- **Look:** two styles, chosen by the owner to stay, with a permanent switcher in the top bar, next to the languages: Drawing (a Swiss engineering drawing, the default) and Receipt. Each is a palette and a first screen in `src/styles/`; the sections are shared. The owner rejected Blocks, Poster, Film, Pixels, Embroidery, Can, Newspaper, Metro, Notes, Form, Ticket, Banknote and Punched card. Not allowed in any style: dark neon backgrounds, purple and blue gradients, glow, glass, identical cards with emoji, marketing talk. Color only encodes a layer of the code.
- **Palette of Drawing:** background `#F5F2EB`, panels `#ECE8DF`, lines `#D6D0C4`, text `#1B1A17`, secondary `#5F5B52`; function patterns `#3A3832`, format `#B86B1B`, data `#1D5B9B`, spare `#2E6F5E`, damage `#B91C1C`. Fonts: IBM Plex Sans and IBM Plex Mono.
- **The QR code** always sits on a white card with a quiet zone of 4 cells (the style section may change the background). A damaged code must scan with a phone right from the screen, so marks leave the middle of a cell clean.
- **Sources:** every outside fact ends with `<Cite id="…" />`, and the source goes into `src/data/sources.ts`, from where it gets into the list at the end of the page. Prefer the primary source, and drop a claim that has none.
- **Two languages:** every visible string goes through `t('по-русски', 'in English')`, including `aria-label` and `title`. The page opens in English.
- **Everything except the site texts is in English:** comments, test output, documents, commit messages. Comments are short and explain only the reasons.
- **Commits:** imperative mood (“Add…”, “Fix…”), without a `Claude-Session` line.
- **Phone codes** in section 08 must open on both iPhone and Android.

## Checks before handing over

```bash
npm test
npm run build
npx vite preview --port 4173 &
node tools/e2e.cjs
node tools/e2e-limits.cjs
```

Scanning with ZXing must be at 100%. The scripts in `tools/` need Playwright. Look at the page at 1366×650, 1440×900, 820 and 390 pixels, in both languages.

`python3 tools/inline.py` packs the page into one file, `dist/single/index.html`, and `node tools/check-single-file.cjs` checks it in a sandbox. The owner reviews the live site, so the artifact is updated only on request: https://claude.ai/artifact/ChoXry8wEMQDyHE78YhyHw.

## Publishing

Every push to `main` runs `.github/workflows/pages.yml`: tests, build, GitHub Pages. A failed test stops the release.

The GitHub account is not linked to Claude, so the API and pull requests are not available from a cloud session, while `git push` works with the key from the environment variable `QR_PUSH_TOKEN`. Never print the key or write it to files or to the repository address.

```bash
git -c http.extraHeader="Authorization: Basic $(printf 'x-access-token:%s' "$QR_PUSH_TOKEN" | base64 -w0)" push origin HEAD
```

## What is next

1. The owner checks the five codes of section 08 on an iPhone and an Android phone and reviews the content.
