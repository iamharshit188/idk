/** Small colour helpers shared by the renderer, finishes and UI. Hex in, hex out. */
export const mixHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return '#' + [16, 8, 0].map(sh => ch(sh).toString(16).padStart(2, '0')).join('');
};
export const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

/* ---- OKLCH: even steps of light and hue, used by the lifelike finish ---- */
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)), toGam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
type Lch = [number, number, number];
const toLch = (hex: string): Lch => {
  const n = parseInt(hex.slice(1), 16), r = toLin(((n >> 16) & 255) / 255), g = toLin(((n >> 8) & 255) / 255), b = toLin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
};
/** back to hex; colours outside sRGB lose chroma, not lightness */
const fromLch = ([L, C0, H]: Lch): string => {
  let C = C0;
  for (let k = 0; ; k++) {
    const a = C * Math.cos(H), b = C * Math.sin(H), l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    const v = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (k >= 12 || (Math.min(...v) > -0.002 && Math.max(...v) < 1.002)) return '#' + v.map(x => Math.round(toGam(Math.min(1, Math.max(0, x))) * 255).toString(16).padStart(2, '0')).join('');
    C *= 0.88;
  }
};
const memo = new Map<string, string>();
const keep = (k: string, make: () => string) => { let v = memo.get(k); if (v === undefined) { if (memo.size > 6000) memo.clear(); v = make(); memo.set(k, v); } return v; };
/** a lighter (d > 0, warmer) or darker (d < 0, cooler and a little richer) version of a colour, d in -1..1. Never mixes with black, which would give mud. */
export const tone = (hex: string, d: number): string => { const q = Math.round(d * 100) / 100; return q === 0 ? hex : keep(hex + q, () => { const [L, C, H] = toLch(hex); return fromLch(q > 0 ? [L + (0.985 - L) * q, C * (1 - 0.55 * q), H + 0.1 * q] : [L * (1 + q), C * (1 - 0.12 * q), H + 0.12 * q]); }); };
/** the same lightness, another hue (degrees) */
export const turnHue = (hex: string, deg: number): string => keep(hex + 'h' + deg, () => { const [L, C, H] = toLch(hex); return fromLch([L, C, H + (deg * Math.PI) / 180]); });
/** whether two colours could belong to one species: near in hue, or both nearly white or grey */
export const kin = (a: string, b: string) => keep(a + '~' + b, () => {
  const [, ca, ha] = toLch(a), [lb, cb, hb] = toLch(b), d = Math.abs(Math.atan2(Math.sin(ha - hb), Math.cos(ha - hb)));
  if (cb < 0.05) return lb > 0.86 || ca < 0.05 ? '1' : ''; // white forms exist of nearly everything, grey-blue ones do not
  return ca >= 0.05 && d < 0.8 ? '1' : '';
}) === '1';
