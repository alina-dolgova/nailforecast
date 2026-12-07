# NailForecast — 3D motion site

Turn the arc of gold 3D medallions with the mouse wheel (the page stays put), click your sign and the medallion glides down; halfway through its turn it becomes a tarot card showing this month's manicure. Scroll on and the card turns again, drops and opens into five 3D press-on nails in the sign's lacquer, which morph through six shapes, then pick an artist who can do the look.

**Stack:** Vite, three.js (one fixed WebGL canvas for every 3D object), Lenis (smooth scroll). No framework.

```bash
npm install
```

```bash
npm run dev
```

With the FastAPI backend running (`python main.py` in the repo root), set `VITE_API_URL=http://localhost:8000` to replace the built-in December forecast with Gemini's.

## How it works

| File | What it does |
|---|---|
| `src/gl/stage.js` | Renderer, lights, and a camera where 1 world unit = 1 CSS pixel, so 3D objects are placed straight from DOM rectangles |
| `src/gl/medallion.js` | Gold coin (lathe geometry), enamel front with the sign's glyph (canvas texture + bump map), back with the month's colours |
| `src/gl/card.js` | The tarot card: manicure photo under a gold arch, the sign glyph and name; gold sun on the back |
| `src/gl/nailset.js` | Five press-on nails on one shared grid, so the six shapes (square, soft square, oval, almond, stiletto, ballerina) morph into each other; lacquer designs per sign painted on canvas |
| `src/main.js` | Wheel and drag turn the arc, colour reveal, title letter-rise, the travelling medallion, scroll-driven shape morph, artists |
| `src/data.js` | December forecast per sign and the optional live API |

Reduced motion: no intro sweep, no spin, no smooth scrolling; shapes change without morphing.

