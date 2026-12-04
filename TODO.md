# Build list

Done: app shell, registry, audience packs (everyone, students, developers, creators, designers, writers, business), Ctrl K finder, drop-any-file box that hands the file to the chosen tool, pinned and recent tools, light/dark theme, 4 engines (unit converter, text transform, calculator, social image), every launch-set tool below, per-page title and meta prerender, sitemap (with `VITE_SITE_URL`), Open Graph image, offline caching (service worker), SPA fallbacks, README, MIT licence.

Slugs matter: `src/registry/audiences.ts` features slugs that appear on pack pages as soon as they exist.

## Launch set (done)

- PDF: `merge-pdf` · `split-pdf` · `rotate-pdf` · `delete-pdf-pages` · `reorder-pdf-pages` · `images-to-pdf` · `pdf-to-images` · `compress-pdf` · `add-page-numbers` · `watermark-pdf` · `pdf-metadata` · `protect-pdf` · `unlock-pdf`
- Images: `image-compressor` · `image-converter` · `image-resizer` · `image-cropper` · `rotate-flip-image` · `photo-editor` · `batch-image-processor` · `remove-exif` · `image-to-base64` · `color-picker-from-image` · `favicon-generator`
- Developer: `json-formatter` · `regex-tester` · `diff-checker` · `jwt-decoder` · `hash-generator` · `timestamp-converter` · `uuid-generator` · `number-base-converter` · `color-converter` · `csv-to-json` · `json-to-csv` · `markdown-preview` · `url-parser` · `lorem-ipsum`
- Utilities and files: `qr-code-generator` · `scientific-calculator` · `random-number-generator` · `pin-generator` · `random-string-generator` · `zip-creator` · `zip-extractor` · `file-checksum` · `file-inspector`
- Calculators (20) and social sizes (12)

## Added in round two (done)

- Design: `gradient-generator` · `palette-generator` · `tints-and-shades` · `contrast-checker` · `box-shadow-generator` · `border-radius-generator` · `px-to-rem`
- Business: `invoice-generator` · `quote-generator` · `receipt-generator` · `payslip-generator` (shared PDF document system, Geist embedded for ₹ € £ ¥)
- Student: `citation-generator` · `cover-page-maker` · `exam-countdown` · `pomodoro-timer`
- Data: `csv-studio` · `json-studio` · `json-to-yaml` · `yaml-to-json` · `sql-formatter` · `xml-formatter`
- Audio and video (mediabunny + WebCodecs): `trim-video` · `crop-video` · `compress-video` · `mute-video` · `video-to-gif` · `video-frame-extractor` · `extract-audio-from-video` · `audio-trimmer` · `audio-converter`
- qpdf runs in a Web Worker; mobile header has a menu with every pack and category

## Next

- [ ] Optional precache of all tool chunks for full offline use (today a tool works offline after it has been opened once)
- [ ] PDF: sign, edit text, fill forms, PDF to text, Word/Excel to PDF
- [ ] Images: background remover (on-device model), meme maker, image to text (OCR), SVG tools
- [ ] Developer: more formatters (HTML, CSS, JS), minifiers, cron parser, JSON schema validator
- [ ] Media: video converter, video speed, merge videos, voice recorder, audio volume and speed
- [ ] Career: resume builder, cover letter, salary hike calculator
- [ ] Non-Latin fonts for document PDFs (Devanagari and others print as "?")

## Site

- [x] GitHub repo, `repoUrl` and `xHandle`
- [x] Deployed to everythingkit.eravue.com
- [ ] Set `VITE_AUDIENCE=students` to make a pack the home page of a separate deploy, if wanted
