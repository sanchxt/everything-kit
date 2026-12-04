# Build list

Done: app shell, registry, audience packs (everyone, students, developers, creators, designers, writers, business), Ctrl K finder, drop-any-file box that hands the file to the chosen tool, pinned and recent tools, light/dark theme, 4 engines (unit converter, text transform, calculator, social image), every launch-set tool below, per-page title and meta prerender, sitemap (with `VITE_SITE_URL`), Open Graph image, offline caching (service worker), SPA fallbacks, README, MIT licence.

Slugs matter: `src/registry/audiences.ts` features slugs that appear on pack pages as soon as they exist.

## Launch set (done)

- PDF: `merge-pdf` · `split-pdf` · `rotate-pdf` · `delete-pdf-pages` · `reorder-pdf-pages` · `images-to-pdf` · `pdf-to-images` · `compress-pdf` · `add-page-numbers` · `watermark-pdf` · `pdf-metadata` · `protect-pdf` · `unlock-pdf`
- Images: `image-compressor` · `image-converter` · `image-resizer` · `image-cropper` · `rotate-flip-image` · `photo-editor` · `batch-image-processor` · `remove-exif` · `image-to-base64` · `color-picker-from-image` · `favicon-generator`
- Developer: `json-formatter` · `regex-tester` · `diff-checker` · `jwt-decoder` · `hash-generator` · `timestamp-converter` · `uuid-generator` · `number-base-converter` · `color-converter` · `csv-to-json` · `json-to-csv` · `markdown-preview` · `url-parser` · `lorem-ipsum`
- Utilities and files: `qr-code-generator` · `scientific-calculator` · `random-number-generator` · `pin-generator` · `random-string-generator` · `zip-creator` · `zip-extractor` · `file-checksum` · `file-inspector`
- Calculators (20) and social sizes (12)

## Next

- [ ] Design: `gradient-generator` · `palette-generator` · `box-shadow-generator` · `contrast-checker`
- [ ] Business: `invoice-generator` · `receipt-generator` · `quote-generator`
- [ ] Media: `audio-trimmer` · `extract-audio-from-video` · `video-frame-extractor` · `video-to-gif` · `trim-video` · `crop-video` (WebCodecs or ffmpeg.wasm)
- [ ] Data: `csv-studio` · `json-studio`
- [ ] Student: `citation-generator` · `exam-countdown` · `pomodoro-timer` · `cover-page-maker`
- [ ] Run qpdf in a Web Worker so large PDFs do not freeze the page
- [ ] Optional precache of all tool chunks for full offline use (today a tool works offline after it has been opened once)

## Site

- [ ] GitHub repo; then set `repoUrl` and `xHandle` in `src/site.config.ts`
- [ ] Deploy (Vercel, Cloudflare Pages, Netlify or GitHub Pages) with `VITE_SITE_URL` set. Set `VITE_AUDIENCE=students` to make a pack the home page of a separate deploy
