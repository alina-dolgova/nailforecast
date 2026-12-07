import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { SIGNS, MONTH, YEAR } from './src/data.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** In dev, serve /scorpio.html etc. with index.html, as the build does. */
function signPagesDev() {
  const names = new Set(SIGNS.map((s) => `/${s.name.toLowerCase()}.html`));
  return {
    name: 'sign-pages-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (names.has(req.url.split('?')[0])) req.url = '/index.html';
        next();
      });
    },
  };
}

/**
 * After the build, write one page per sign (aries.html … pisces.html) next to index.html.
 * Each has its own title, description and the forecast text in plain HTML, so search
 * engines and link previews see the sign; the script then opens the arc on that sign.
 */
function signPages() {
  let outDir = 'dist';
  return {
    name: 'sign-pages',
    apply: 'build',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8');
      for (const s of SIGNS) {
        const title = `${s.name} nails for ${MONTH} ${YEAR} — NailForecast`;
        const full = `${s.name} manicure for ${MONTH}: ${s.look}. ${s.description}`;
        const desc = full.length > 158 ? full.slice(0, full.lastIndexOf(' ', 155)) + '…' : full;
        const page = html
          .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
          .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">\n<meta property="og:title" content="${esc(title)}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:image" content="photos/${s.name.toLowerCase()}.jpg">`)
          .replace(/(<p class="dates" id="dates">)[^<]*/, `$1${esc(s.dates)}`)
          .replace(/(<span id="title"[^>]*>)[^<]*/, `$1${esc(s.name)}`)
          .replace(/(<h2 class="disp" id="fcHead">)[^<]*/, `$1${esc(s.name)}`)
          .replace(/(<p class="fc-style" id="fcStyle">)[^<]*/, `$1${esc(s.look)}`)
          .replace(/(<p class="fc-desc" id="fcDesc">)[^<]*/, `$1${esc(s.description)}`)
          .replace(/(<ul class="wear" id="fcWear">)<\/ul>/, `$1${s.outfits.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>`);
        writeFileSync(resolve(outDir, `${s.name.toLowerCase()}.html`), page);
      }
    },
  };
}

export default defineConfig({
  base: './',
  server: { port: 5173 },
  build: {
    rollupOptions: {
      // three.js in its own file: it is cached separately and changes far less often than the site code
      output: { manualChunks: { three: ['three'] } },
    },
  },
  plugins: [signPages(), signPagesDev()],
});
