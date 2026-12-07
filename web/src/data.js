// December 2026 fallback forecast. When the FastAPI backend runs
// (VITE_API_URL), its Gemini forecast replaces colours, shapes, style and outfits.

import { GEMINI_FORECAST } from './forecast-2026-12.js';

export const MONTH = 'December';
export const YEAR = 2026;

export const SHAPES = ['square', 'soft square', 'oval', 'almond', 'stiletto', 'ballerina'];

// glyph: SVG path in a 24x24 box, drawn as a stroke.
export const SIGNS = [
  {
    name: 'Aries', dates: 'Mar 21 – Apr 19', flav: '#6e1622',
    glyph: 'M12 21V11M12 11C12 4 5 3 5 8c0 3 2 4 4 3M12 11c0-7 7-8 7-3 0 3-2 4-4 3',
    colors: [['#c8121e', 'Cherry red'], ['#d8b46a', 'Gold rim'], ['#f4ece6', 'Milk']],
    shapes: ['almond', 'oval', 'stiletto'], style: 'Glossy cherry red with a thin gold rim.',
    outfits: ['White shirt and gold hoops', 'Black trousers, red lip', 'Camel coat'],
  },
  {
    name: 'Taurus', dates: 'Apr 20 – May 20', flav: '#3f5648',
    glyph: 'M5 4c1 4 4 5 7 5s6-1 7-5M12 9a5 5 0 1 0 0 10 5 5 0 0 0 0-10',
    colors: [['#8fa595', 'Sage'], ['#f0d3cd', 'Blush'], ['#c39a6b', 'Gold line']],
    shapes: ['soft square', 'square', 'oval'], style: 'Sage and blush, split by a fine gold stripe.',
    outfits: ['Oatmeal knit', 'Sage scarf', 'Pearl studs'],
  },
  {
    name: 'Gemini', dates: 'May 21 – Jun 20', flav: '#4b4a5e',
    glyph: 'M5 4c4 2 10 2 14 0M5 20c4-2 10-2 14 0M9 5v14M15 5v14',
    colors: [['#c9c9cc', 'Silver chrome'], ['#ece4a6', 'Lemon chrome'], ['#f4f4f2', 'Clear']],
    shapes: ['oval', 'almond', 'square'], style: 'Two chromes, cut into geometric blocks.',
    outfits: ['Grey blazer', 'Silver rings', 'White sneakers'],
  },
  {
    name: 'Cancer', dates: 'Jun 21 – Jul 22', flav: '#33476a',
    glyph: 'M4 10c2-4 12-5 16-1M20 14c-2 4-12 5-16 1M7 10a2 2 0 1 0 0 .1M17 14a2 2 0 1 0 0 .1',
    colors: [['#eef0f5', 'Milky white'], ['#c7d6ef', 'Sky pearl'], ['#ffffff', 'Shimmer']],
    shapes: ['oval', 'soft square', 'almond'], style: 'Milky pearl with a soft blue shimmer.',
    outfits: ['Soft blue cardigan', 'Pearl studs', 'Linen shirt'],
  },
  {
    name: 'Leo', dates: 'Jul 23 – Aug 22', flav: '#6a4c10',
    glyph: 'M8 15a3 3 0 1 0 0 .1M8 15c0-6 2-10 6-10s5 4 3 8-3 6 0 7',
    colors: [['#c99a2e', 'Mirror gold'], ['#f1d27a', 'Champagne'], ['#3a2a0a', 'Bronze']],
    shapes: ['almond', 'stiletto', 'oval'], style: 'Full mirror gold chrome.',
    outfits: ['Black dress', 'Gold everything', 'Red lip'],
  },
  {
    name: 'Virgo', dates: 'Aug 23 – Sep 22', flav: '#45503a',
    glyph: 'M4 6v13M4 8c1.5-2.5 4-2.5 4 1v10M8 9c1.5-2.5 4-2.5 4 1v9M12 10c1.5-2.5 4-2.5 4 1v4c0 3-2 5-4 5.5M16 13c2.5-1.5 5 0 4 3s-5 4.5-9 3',
    colors: [['#8e9a7a', 'Sage'], ['#ece3cf', 'Cream'], ['#6f7a5a', 'Olive']],
    shapes: ['square', 'soft square', 'oval'], style: 'Sage and cream negative space.',
    outfits: ['Linen trousers', 'Olive coat', 'Loafers'],
  },
  {
    name: 'Libra', dates: 'Sep 23 – Oct 22', flav: '#6a3f5e',
    glyph: 'M4 19h16M4 15h5a3 3 0 1 1 6 0h5',
    colors: [['#f2c4cc', 'Glazed pink'], ['#ddd2ee', 'Lilac pearl'], ['#fff4f6', 'Glaze']],
    shapes: ['oval', 'almond', 'soft square'], style: 'Glazed pink and lilac pearl.',
    outfits: ['Pastel slip dress', 'Silver chain', 'Cream knit'],
  },
  {
    name: 'Scorpio', dates: 'Oct 23 – Nov 21', flav: '#4a0f22',
    glyph: 'M3 6v13M3 8c1.5-2.5 4-2.5 4 1v10M7 9c1.5-2.5 4-2.5 4 1v9M11 10c1.5-2.5 4-2.5 4 1v6c0 2 1 3 3 3h3.5M19 17.5l2.5 2.5-2.5 2.5',
    colors: [['#5e0f22', 'Burgundy'], ['#9b2a3e', 'Garnet'], ['#1a0a10', 'Black cherry']],
    shapes: ['stiletto', 'almond', 'oval'], style: 'Burgundy velvet cat-eye.',
    outfits: ['Black turtleneck', 'Leather jacket', 'Silver cuffs'],
  },
  {
    name: 'Sagittarius', dates: 'Nov 22 – Dec 21', flav: '#3a1d6e',
    glyph: 'M5 19L19 5M19 5h-8M19 5v8M7 11l6 6',
    colors: [['#4a1f8c', 'Royal violet'], ['#3fc9c6', 'Lagoon turquoise'], ['#d8b46a', 'Gold flake']],
    shapes: ['ballerina', 'almond', 'oval'],
    style: 'Deep violet on four nails, one turquoise marble accent with gold flakes.',
    outfits: ['Velvet violet top', 'Gold hoops', 'Wide jeans'],
  },
  {
    name: 'Capricorn', dates: 'Dec 22 – Jan 19', flav: '#2f2a2a',
    glyph: 'M4 6c2 0 3 2 3 4v8M7 9c1-3 4-3 5 0v6c0 3 3 5 6 4a3 3 0 1 0-3-4',
    colors: [['#3a2f2c', 'Matte espresso'], ['#b98a5e', 'Copper line'], ['#5a5a5f', 'Graphite']],
    shapes: ['square', 'soft square', 'almond'], style: 'Matte espresso with copper lines.',
    outfits: ['Camel coat', 'Chunky boots', 'Grey knit'],
  },
  {
    name: 'Aquarius', dates: 'Jan 20 – Feb 18', flav: '#1d2c80',
    glyph: 'M3 10l3-3 3 3 3-3 3 3 3-3 3 3M3 17l3-3 3 3 3-3 3 3 3-3 3 3',
    colors: [['#1f3fc4', 'Cobalt'], ['#c9ccd6', 'Silver glitter'], ['#ffffff', 'White']],
    shapes: ['almond', 'stiletto', 'oval'], style: 'Cobalt with silver glitter triangles.',
    outfits: ['Cobalt knit', 'Silver sneakers', 'White jeans'],
  },
  {
    name: 'Pisces', dates: 'Feb 19 – Mar 20', flav: '#24524a',
    glyph: 'M6 4c3 4 3 12 0 16M18 4c-3 4-3 12 0 16M5 12h14',
    colors: [['#2f6b5e', 'Sea green chrome'], ['#b9a3e3', 'Lilac aurora'], ['#e6e9f2', 'Crystal']],
    shapes: ['almond', 'oval', 'ballerina'], style: 'Aurora chrome with tiny crystals.',
    outfits: ['Sheer lilac blouse', 'Pearl clips', 'Satin skirt'],
  },
];

export const photoUrl = (sign) => `photos/${sign.name.toLowerCase()}.jpg`;

/** Zodiac sign index for today's date, to start the arc on the current sign. */
export function currentSignIndex(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate();
  const last = [19, 18, 20, 19, 20, 20, 22, 22, 22, 22, 21, 21];
  const startOfMonth = [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]; // sign that the month starts in
  const i = startOfMonth[m - 1];
  return day <= last[m - 1] ? i : (i + 1) % 12;
}

// Gemini's own words for each sign: look name, description, what to wear with it.
// (colours, shapes and the hand-painted lacquer above stay as they are)
for (const s of SIGNS) Object.assign(s, GEMINI_FORECAST[s.name] || {});

/** Merge a live forecast from the backend into a sign, if the API is set and answers. */
export async function loadLiveForecast(sign) {
  const base = import.meta.env.VITE_API_URL;
  if (!base) return sign;
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/manicure/${sign.name}`);
    if (!res.ok) return sign;
    const { result } = await res.json();
    const names = sign.colors.map((c) => c[1]);
    return {
      ...sign,
      colors: result.colors.slice(0, 3).map((hex, i) => [hex, names[i] || hex]),
      shapes: result.shape.map((s) => s.toLowerCase()).filter((s) => SHAPES.includes(s)).concat(sign.shapes).slice(0, 3),
      look: result.style || sign.look,
      description: result.description || sign.description,
      outfits: result.outfits?.length ? result.outfits : sign.outfits,
      photo: result.image?.url,
    };
  } catch {
    return sign;
  }
}
