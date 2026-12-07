# NailForecast — 3D motion site

Pick your zodiac sign on an arc of gold 3D medallions, scroll into this month's forecast while the medallion flips through the steps, watch it burst into a storm of rhinestones and lacquer drops, then try the colours on a 3D hand with six nail shapes.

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
| `src/gl/hand.js` | Loads the hand model, slims it, fades the cut wrist in the shader, colour and shape changes, drag to turn |
| `src/gl/nails.js` | Procedural nails: ray-cast onto each fingertip, outline per shape (square, soft square, oval, almond, stiletto, ballerina) |
| `src/gl/storm.js` | One wave of instanced rhinestones, gold flakes and lacquer drops |
| `src/main.js` | Arc layout, drag and flick, colour reveal, title letter-rise, pinned forecast with flips, the travelling medallion, hand section, artists |
| `src/data.js` | December forecast per sign and the optional live API |

Reduced motion: no intro, autoplay, flips, storm or smooth scrolling.

Hand model: “Male Hand Base Mesh” by Yazid-23 on CGTrader (royalty-free licence).
