# Pathways

An independent, readable TypeScript interpretation of the immersive gallery at
[pathways.pplx.app](https://pathways.pplx.app/), built with Next.js, React, and Three.js.
Not affiliated with the original project.

[Live gallery](https://pathways.genisisiq.com/) ·
[Source repository](https://github.com/vibewatch/pathways)

## What is included

- An endless, tiled 3D corridor with a reflected floor, atmospheric fog, bloom,
  hover captions, drag-to-look, wheel movement, arrow/WASD movement, and double-click approach.
- All 821 collection images, downloaded locally, with locally generated thumbnails
  and a compact image atlas. Every work retains its collection, creator, source URL,
  and public-domain/CC0 rights information.
- A locally hosted Newsreader font, redistributed with its SIL Open Font License.
- Random discovery, image details, full-size image links, searchable credits,
  shareable `#tile=...` URLs, and a `?poster=1` view.
- Independently written chronological ordering and visual connections games:
  three levels, six rounds, and a persistent personal leaderboard.
- Responsive layouts, modal keyboard focus management, reduced-motion support,
  and a browsable image-grid fallback if WebGL is unavailable.

## Reference stack analysis

The public reference document and module imports were inspected on November 2, 2026.
The reference uses native JavaScript ES modules, an HTML import map, Three.js 0.183.0,
custom GLSL, instanced tile geometry, an EffectComposer pipeline, bloom, and custom
camera/motion modules. Images are delivered through five WebP atlases, with optional
KTX2/Basis GPU compression and smaller textures for phones. Its interface is DOM/CSS,
using the Newsreader serif typeface. Public JSON supplies image metadata; a separate
game module calls a score backend. The response is served through Cloudflare;
that alone does not establish the upstream hosting framework or backend language.
There is no evidence in the entry document of React or Next.js.

This implementation does **not** copy or decompile the reference's application code,
editorial descriptions, or puzzle data. It recreates the general experience with
independently authored, typed modules. It uses its own atlas generation, rendering
implementation, movement behavior, game generation, and UI styles. Consequently,
the exact original motion programmes, shaders, and server leaderboard are not
reproduced. GitHub Pages serves static files only; scores here are stored on-device.
Reference thumbnail URLs return 404, so thumbnails are generated from the available
full-size public-domain/CC0 files rather than relying on broken reference URLs.

## Development

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm run lint
npm run build
npm test
```

Browser tests run against the production static export with system Google Chrome
at `/usr/bin/google-chrome`. Set `TEST_BASE_URL` to test an already deployed site.
The test suite includes desktop/mobile WebGL rendering, interaction checks,
collection integrity, all six game rounds, persisted scores, and WebGL fallback.

To re-download the licensed image collection and rebuild the atlas:

```sh
npm run assets
npm run atlas
```

`npm run assets` rejects unrecognized image licenses and unsafe paths, retries network
failures, verifies WebP signatures, and resumes existing downloads.

## Publishing

The GitHub Actions workflow builds a static export and publishes it through the
GitHub Pages deployment API on pushes to `main`.
Enable GitHub Pages with **GitHub Actions** as the source in repository settings.
The deployed site uses the custom domain in `public/CNAME`. An optional base path
can still be supplied for a project-path build:

```sh
NEXT_PUBLIC_BASE_PATH=/pathways npm run build
```

## Rights and attribution

Image rights and source links are recorded for every work in
`public/data/manifest.json` and displayed in the credits and detail panels.
The manifest reports these works as public domain or CC0; institutional usage
guidelines can still apply, especially NASA's restrictions on endorsement and
insignia. No affiliation or endorsement is claimed. Original photographs and
artworks remain attributed to their listed creators and collections.
