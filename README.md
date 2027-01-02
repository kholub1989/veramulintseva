# Vera Mulintseva — Portfolio Site

A single-page portfolio site for [Vera Mulintseva](https://www.veramulintseva.com/), an NYC-based UGC creator. Built with vanilla HTML/CSS/JS and bundled with [Vite](https://vitejs.dev/), with no frontend framework.

## Getting started

Requires Node `22.12.0` (see `.nvmrc`).

```bash
npm install
npm run dev       # dev server
npm run build     # production build to dist/
npm run preview   # preview the production build
```

There are no tests or linter, so check changes in the browser, in light and dark mode and at phone, tablet and desktop widths.

## Structure

- `index.html`: all page markup
- `src/main.js`: theme toggle, navigation, lightbox, video filtering and playback, "Load More", contact form (EmailJS)
- `src/css/styles.css`: the only stylesheet, with color and layout tokens in `:root`
- `content/`: videos, photos and video categories as JSON
- `scripts/sync-content.mjs`: writes `content/` into `index.html`, automatically before `dev` and `build`
- `public/`: static files served as-is (media, favicons, SEO files, security headers, the `/admin` CMS)

## Editing content

Videos, photos and categories are edited at [/admin](https://www.veramulintseva.com/admin) (Decap CMS, GitHub login). Saving commits to `main`, so pull before working locally. See the [CMS guide](docs/vera-cms-guide.md).

Don't hand-edit the `<!-- cms:... -->` regions in `index.html`: the sync script overwrites them.

To use `/admin` locally without logging in, run `npx decap-server` next to `npm run dev` and open `/admin/index.html`.

## Deployment

Hosted on Netlify, which deploys on every push to `main`. The build command and publish folder are set in `netlify.toml`.

Security headers and the Content Security Policy live in `public/_headers`. New external hosts must be added there, and editing the inline theme script in `index.html` means updating its hash.
