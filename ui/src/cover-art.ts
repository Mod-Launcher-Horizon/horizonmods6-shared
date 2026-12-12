// Generated cover art, pure data: a skyline under a ringed planet, stable per seed. Each app renders it as SVG (viewBox 0 0 200 120).
export type CoverArt = {
  top: string; mid: string; glow: string;
  planet: { x: number; y: number; r: number; tilt: number };
  stars: { x: number; y: number; r: number; o: number }[];
  back: { x: number; w: number; h: number }[];
  front: { x: number; w: number; h: number }[];
  windows: { x: number; y: number }[];
};

const PALETTES = [
  ["#1a1250", "#4b2aa8", "#c791ff"], ["#120c3a", "#2d2a8f", "#6fd0ff"], ["#2a0f4a", "#8a2ba8", "#ff9fd0"],
  ["#101a40", "#3a3f9f", "#ffc47a"], ["#1c0e3a", "#5a2fc8", "#9ef0d8"], ["#150c30", "#3b1e7a", "#ffe0b8"],
] as const;

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return (((r ^ (r >>> 14)) >>> 0) % 100000) / 100000;
  };
}

export function coverArt(seed: string): CoverArt {
  const n = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const r = rng(n);
  const [top, mid, glow] = PALETTES[n % PALETTES.length] as readonly [string, string, string];
  // kept inside the band that survives both wide (cards) and square (thumbnails) crops
  const planet = { x: 62 + r() * 76, y: 44 + r() * 12, r: 9 + r() * 6, tilt: -30 + r() * 40 };
  const stars = Array.from({ length: 7 }, (_, i) => ({ x: r() * 200, y: r() * 52, r: i % 3 === 0 ? 1.1 : 0.6, o: 0.35 + r() * 0.5 }));
  const city = (min: number, max: number, wMin: number, wMax: number) => {
    const out: { x: number; w: number; h: number }[] = [];
    for (let x = -4; x < 204; ) { const w = wMin + r() * (wMax - wMin); out.push({ x, w, h: min + r() * (max - min) }); x += w + r() * 2; }
    return out;
  };
  const back = city(14, 34, 9, 18), front = city(8, 26, 7, 15);
  const windows = front.filter((_, i) => i % 2 === 0).map((b) => ({ x: b.x + b.w * 0.3, y: 102 - b.h + 4 }));
  return { top, mid, glow, planet, stars, back, front, windows };
}
