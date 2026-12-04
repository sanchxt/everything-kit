# Everything Kit

Free tools that run in your browser. PDFs, images, audio and video, text, code, data, design, documents, calculators and everyday utilities.

Live at https://everythingkit.eravue.com

- No uploads. Files are read and processed on your device.
- No accounts, no tracking.
- Open source (MIT).

## Packs

The same tools are grouped into packs for different kinds of work, each with its own front page:

| Path | For |
| --- | --- |
| `/` | Everyone |
| `/for/students` | Assignments, forms, attendance and grades |
| `/for/developers` | Formatters, encoders, hashes, converters |
| `/for/creators` | Social image sizes, captions, photo fixes |
| `/for/designers` | Colour, favicons, asset prep |
| `/for/writers` | Word counts, drafts, clean text |
| `/for/business` | Tax, margins, loans, documents |

A pack can also be the home page of its own deploy: build with `VITE_AUDIENCE=students`.

## Develop

```sh
pnpm install
pnpm dev
```

Opens on http://localhost:5183.

```sh
pnpm build
```

Type-checks, builds to `dist/`, and writes a static HTML file per tool, category and pack with its own title and description. Set `VITE_SITE_URL=https://your.domain` to add canonical URLs and `sitemap.xml`. `dist/` is a static site that runs on any static host.

## Adding a tool

- One-off tool: `src/tools/<category>/<slug>.tsx` plus an entry in that folder's `_manifest.ts`.
- A family of similar tools: add data to `src/engines/data/` and let an engine in `src/engines/` render them (`unit-converter`, `text-transform`, `calculator`, `social-image`).
- Tag the tool with `audiences` so it shows up in the right packs (`src/registry/audiences.ts`).

Shared controls live in `src/components/ui.tsx`. The UI uses three tones only, defined in `src/styles.css`.

## Licence

MIT
