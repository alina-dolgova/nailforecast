# NailForecast

**A monthly manicure forecast for every zodiac sign, told through a 3D scroll story.**

**Live:** https://nailforecast.zodiac-nails.workers.dev

<p>
  <img src="docs/desktop.png" alt="NailForecast on desktop: an arc of gold 3D zodiac medallions with Scorpio selected" width="68%">
  <img src="docs/phone.png" alt="NailForecast on a phone" width="26%">
</p>

Pick your sign on an arc of gold medallions. The medallion flips into a tarot card that shows this month's manicure, then opens into five 3D press-on nails that morph through six nail shapes. Below that is the sign's forecast, what to wear with it, and a demo list of nail artists. The footer shows all twelve constellations, drawn from real star positions, and the tarot card can be saved as a picture.

## What's inside

| Part | Tech | What it does |
|---|---|---|
| **Website** (`web/`) | Vite, three.js, Lenis, plain JavaScript | One fixed WebGL canvas for all 3D objects, with a camera where 1 unit = 1 CSS pixel, so 3D objects follow the page layout. It has a touch-first phone layout, reduced-motion support, and a separate SEO page for each sign (`/leo`, `/aries`, …). |
| **Forecast generator** (`ai.py`) | Google Gemini, Pydantic | Writes each sign's monthly look, description and outfit pairings as structured JSON |
| **Photos & palettes** (`photos.py`, `monthly.py`) | Pixabay / Openverse APIs, ColorThief, Pillow | Finds manicure photos, filters out skin and background colours, and extracts each look's lacquer palette |
| **API** (`main.py`) | FastAPI, SQLite | `GET /zodiac` and `GET /manicure/{sign}`, with results cached in the database |

The public site is fully static and hosted on Cloudflare. Each month's Gemini forecast is exported into `web/src/forecast-YYYY-MM.js` at build time, so no API key ever reaches the browser.

## 3D details

- **Medallions:** lathe-turned gold coins with an enamel face. The glyph is a canvas texture with a bump map.
- **Nails:** a shared parametric grid gives the cuticle curve, side arch, rolled free edge and real thickness. Because every shape uses the same grid, square, soft square, oval, almond, stiletto and ballerina morph smoothly into each other. The gloss comes from a physical clear-coat material that reflects a custom "studio" environment (softbox and strip light). Copper lines, gold flakes and glitter are painted into a metalness map, so they shine like foil.
- **Performance:** three.js loads as its own chunk. On phones, textures are smaller and the pixel ratio is capped, and nothing renders while no 3D object is on screen.

## Run it locally

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

Optional live backend:

```bash
python -m venv venv && venv\Scripts\activate   # Windows
pip install -r requirements.txt
cp .env.example .env                              # add your GEMINI_API_KEY
python main.py                                    # http://localhost:8000
```

Then start the site with `VITE_API_URL=http://localhost:8000`.

## Deploy

Cloudflare Workers Builds deploys every push to `main`, once the Worker is connected to this repository (Settings → Builds). Settings: root directory `web`, build command `npm run build`, deploy command `npx wrangler deploy`. The Worker's name and assets folder are in `web/wrangler.jsonc`.

By hand, from `web/`:

```bash
npm run build
npx wrangler deploy
```

---

A portfolio project by Alina Dolgova. The artists and the "For salons" section are demo content.
