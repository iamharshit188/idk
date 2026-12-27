import { rng } from '@/engine/core/rng';
export interface Palette { n: string; bg: string; flower: string; stem: string; line: string; text: string; bg2?: string; /** two companion flower colours (lifelike finish); without them they are derived from `flower` */ acc?: [string, string]; /** foliage colour when it differs from the stems */ leaf?: string }
const P = (n: string, bg: string, flower: string, stem: string, line: string, text: string, bg2?: string, acc?: [string, string], leaf?: string): Palette => ({ n, bg, flower, stem, line, text, bg2, ...(acc ? { acc } : {}), ...(leaf ? { leaf } : {}) });
export const PALETTES: Palette[] = [
  P('Rose noir', '#000000', '#FF1A00', '#3257FF', '#FFB4A8', '#FFFFFF', '#14060A'),
  P('Paper', '#F3EEE4', '#FF3B1F', '#1C2B8F', '#FFD2C4', '#111111', '#E6DFD0'),
  P('Midnight', '#0D1B4C', '#FF5A4E', '#9FB4FF', '#FFD6CF', '#FFFFFF', '#050B26'),
  P('Citrus', '#0E1A12', '#FF8A00', '#1FA463', '#FFE2B8', '#FFF6E8', '#06100A'),
  P('Orchid', '#140A1F', '#E63CFF', '#2FB8A6', '#F9D1FF', '#FFFFFF', '#2A1245'),
  P('Moss', '#133A2A', '#FFB7C5', '#7FD18B', '#FFFFFF', '#F6F1E7', '#0A2217'),
  P('Tomato', '#FF1400', '#FFF1E0', '#0B0B0B', '#FF1400', '#000000', '#C20F00'),
  P('Butter', '#FFE9A8', '#E4002B', '#0F5132', '#FFC2C2', '#1A1A1A', '#FFD66B'),
  P('Blush', '#FAD4D8', '#C8102E', '#274690', '#FFE3E6', '#1A1A1A', '#F4B6BD'),
  P('Mono', '#000000', '#F2F2F2', '#6E6E6E', '#000000', '#FFFFFF', '#1C1C1C'),
  P('Lagoon', '#06222B', '#FFD166', '#06D6A0', '#FFF3C4', '#EFFFFA', '#02111A'),
  P('Ember', '#1B0A06', '#FF7A1A', '#C23B22', '#FFD0A6', '#FFEBD9', '#3A1208'),
  P('Sakura', '#F7EEEE', '#D24D74', '#5B7F5A', '#FFFFFF', '#3A1F2B', '#FFDCE5'),
  P('Ink', '#F7F7F2', '#111111', '#C23B22', '#F7F7F2', '#111111', '#E5E5DC'),
  P('Dusk', '#2B1B3D', '#FF9E7A', '#7AD7F0', '#FFE0D1', '#FFF5EE', '#4A2A5E'),
  P('Matcha', '#E6EFD8', '#2F6B3A', '#8A5A2B', '#F4FBE8', '#17301C', '#CFE0B4'),
  P('Neon', '#05010D', '#FF2BD6', '#00F0FF', '#FFE6FB', '#FFFFFF', '#1A0638'),
  P('Coral reef', '#003B46', '#FF6F59', '#9AE6B4', '#FFE1D6', '#F2FFFB', '#00232B'),
  P('Lavender', '#E8E1F5', '#7B4DFF', '#2A7F62', '#FFFFFF', '#1D1536', '#D2C6EC'),
  P('Saffron', '#2A1500', '#FFB300', '#B23A00', '#FFE9B0', '#FFF4DB', '#4A2600'),
  P('Glacier', '#E9F4FA', '#2E86DE', '#16A085', '#FFFFFF', '#0C2B3F', '#CFE6F3'),
  P('Burgundy', '#2A0610', '#E8B4B8', '#6BAF92', '#FFF0F1', '#FFF7F7', '#4A0D1C'),
  P('Cobalt', '#F4F0E6', '#1F3FFF', '#FF5A1F', '#DDE4FF', '#0A1030', '#E7DFCB'),
  P('Forest floor', '#0B1A12', '#E8D8A0', '#4FA36B', '#FFF8DC', '#F0F5E6', '#04100A'),
  P('Peach fuzz', '#FFE3D1', '#FF6B4A', '#7C4A8F', '#FFF3EA', '#2A1620', '#FFCDB0'),
  P('Slate', '#1E232B', '#F2C14E', '#7FB3D5', '#FFF0C7', '#F5F7FA', '#0E1116'),
  P('Poppy field', '#F6F0DC', '#D2341F', '#3F6B3A', '#FFD3CE', '#1A1A1A', '#EADFB8'),
  P('Aurora', '#04141F', '#7CFFCB', '#B388FF', '#E6FFF6', '#F0FFFA', '#021018'),
  P('Terracotta', '#3A1D12', '#F4A261', '#2A9D8F', '#FFE8D1', '#FFF6EC', '#24100A'),
  P('Bubblegum', '#FFD6F0', '#FF3CAC', '#3A0CA3', '#FFFFFF', '#2B0A3D', '#FFB8E4'),
  P('Deep sea', '#041C2C', '#FF7A90', '#2EC4B6', '#FFE3E8', '#EAFBFF', '#020E18'),
  P('Reef', '#062B3A', '#FF9F68', '#3FBFA6', '#FFF1D6', '#F2FFFC', '#031821'),
  P('Abyss', '#02060F', '#5BE7FF', '#7B5CFF', '#D8F7FF', '#E8F6FF', '#0B1530'),
  P('Cosmos', '#0A0620', '#FFD166', '#8A7FD6', '#FFF3C4', '#F5F0FF', '#1B1040'),
  P('Nebula', '#150B2E', '#FF5FA2', '#5CE1E6', '#FFD1E8', '#FFFFFF', '#2B1259'),
  P('Autumn', '#2B140A', '#E8731C', '#A8652A', '#FFD9A0', '#FFF1DE', '#1A0B05'),
  P('Harvest', '#F3E2C0', '#B53A15', '#6B4A1F', '#FFD27F', '#2E1C0E', '#E8D3A8'),
  P('Frost', '#EAF4FB', '#6FA8DC', '#8FA9C2', '#FFFFFF', '#16324A', '#D5E6F3'),
  P('Winter night', '#0B1426', '#A8D8FF', '#6C8FB5', '#FFFFFF', '#F2F8FF', '#050A16'),
  P('Candy', '#FFE6F3', '#FF4F9A', '#7A5CFF', '#FFFFFF', '#4A1038', '#FFC9E4'),
  P('Cotton', '#E9F7FF', '#FF8FC7', '#6FD3C0', '#FFFFFF', '#2D2A4A', '#CDEBFA'),
  P('Toadstool', '#1B1A12', '#E4572E', '#8AA66B', '#F6E6C8', '#F6EFD9', '#0E0D08'),
  P('Meadow', '#EEF6DC', '#F25C7A', '#4C8C2B', '#FFF2A8', '#1F3314', '#DCEBBB'),
  P('Lavender field', '#EFE9FA', '#8E6CE0', '#5E8A5A', '#FFFFFF', '#2A1F4A', '#DCD2F2'),
  P('Sunflower', '#FFF3C2', '#F5A300', '#4C7A1E', '#6B3E00', '#2B1B00', '#FFE48A'),
  P('Sunset', '#2A0F2E', '#FF7A59', '#FFC857', '#FFE3C2', '#FFF4E8', '#4A1A3A'),
  P('Retro print', '#F4E7C8', '#E4572E', '#2E86AB', '#FFD166', '#2B2B2B', '#E8D6AE'),
  P('Monsoon', '#0F2A2A', '#F2C14E', '#4FB286', '#FFF0C2', '#EAF7F0', '#071818'),
  P('Peony', '#2A0E1C', '#FF8FB1', '#7DB07A', '#FFE0EA', '#FFF2F6', '#1A0711'),
  P('Botanical plate', '#EFE6D2', '#B5483A', '#5C6B3C', '#3B2F22', '#2E2418', '#E2D5B8'),
  P('Cyanotype', '#12356B', '#EAF2FF', '#8FB6E8', '#CFE2FF', '#F2F7FF', '#0A2550'),
  P('Woodblock', '#EFE5D0', '#C8463B', '#1F3A5F', '#D9A441', '#1B2A41', '#E1D3B6'),
  P('Cut-out', '#F4EBDD', '#DB4F23', '#1F4FA3', '#F4B6C2', '#1C1C1C', '#EADFCB'),
  P('Art nouveau', '#D9CBA3', '#B65C5C', '#5E6F4B', '#E9D8A6', '#3A2D1E', '#CBBB8E'),
  P('Dark academia', '#1E1A17', '#BF4A4D', '#76906A', '#C9A96E', '#E8DCC5', '#2A231E'),
  P('Pastel hotel', '#F6D9C8', '#E58C8A', '#4E8D8C', '#F3E3B3', '#3B2A32', '#F0C9B5'),
  P('Spirit meadow', '#CFE4D1', '#C9564F', '#3E7A4F', '#FFF4C7', '#2B4C3B', '#BBD8BF'),
  P('Sumi', '#F2EFE6', '#1A1A1A', '#4A4A4A', '#9A9A9A', '#141414', '#E7E3D7'),
  P('Clay', '#E8D2BC', '#C4553A', '#56694A', '#F1E1CF', '#3A2418', '#DCC2A8'),
  P('Moon garden', '#141B2D', '#E6E1CF', '#5F7A9A', '#F4EFD9', '#E9E6DA', '#0B101D'),
  P('Dusty rose', '#F0DCD6', '#C9737C', '#7A8B6F', '#FFF1EA', '#4A2E33', '#E6CAC3'),
  P('Riso', '#F3EDE0', '#E2396F', '#3255A4', '#FFD36B', '#243B8C', '#EAE2D1'),
  P('Lichen', '#C9D3BC', '#E8A76C', '#4D5E3F', '#F1EAD2', '#2A3323', '#B9C5AA'),
  P('Plum wine', '#2B1620', '#E7A8B2', '#8C9A6A', '#E8C5A0', '#F1E3E0', '#1C0D14'),
  P('Fog', '#DDE2E1', '#6F8F9B', '#4C6360', '#F3F6F5', '#26363A', '#CDD5D4'),
  P('Evergreen', '#17261F', '#D6B26A', '#6E9A7D', '#EBDDB4', '#EEE9D6', '#0F1A15'),
  P('Wisteria', '#E3DCEF', '#8C6BB1', '#6E8F6A', '#F6F1FB', '#35244A', '#D3C8E3'),
  P('Linen', '#EDE6D8', '#B25F3A', '#7C8C6C', '#FAF4E6', '#3D3328', '#DFD6C3'),
  P('Night market', '#1D1B2F', '#F0A07C', '#7B8FBF', '#F7DCC9', '#F3EBE3', '#13121F'),
  P('Velvet', '#120A0C', '#C9504B', '#6E8A66', '#E9C9BF', '#F2E6DE', '#1F1014'),
  P('Aster', '#2A2140', '#C9A0DC', '#7C8FB0', '#EBD9F2', '#F4ECF8', '#3D2F5C'),
  // lifelike themes (append only: settings store the index; indices must stay below CUSTOM_PALETTE)
  P('Conservatory', '#22382A', '#F4B4C8', '#5C8A3E', '#FFE0EA', '#F7F3E4', '#A9C2A0', ['#E4607A', '#8FA6E6']),
  P('Red velvet', '#080305', '#B3122A', '#4E6B3C', '#F0B9A8', '#F5E9DF', '#1E0A0F', ['#7E0F22', '#C22A40']),
  P('Golden hour', '#F2C27A', '#F6B21B', '#6B7F2E', '#FFE28A', '#3A1E0C', '#F6D9A0', ['#E4501E', '#FBF3E0']),
  P('Blue hour', '#101A3C', '#6366D6', '#4F7A6E', '#EDEBFF', '#EDEBFA', '#33406E', ['#7C8FE0', '#E9DDF7']),
  P('Herbarium', '#EDE2C8', '#C2452E', '#6F7A45', '#F2D9C9', '#33271B', '#E0D0AC', ['#E9B4BE', '#6A6796']),
  P('First light', '#F6E4E6', '#F7C3D2', '#5E4334', '#F08BA8', '#4A2433', '#CFE3F1', ['#FFFFFF', '#EE9DB6'], '#7C9A5C'),
  P('White garden', '#1D2A24', '#F6F3EA', '#5F8560', '#FFFFFF', '#F3F1E6', '#324A3E', ['#E9E4C8', '#D5E3D2']),
  P('Dutch still life', '#120D09', '#E8876A', '#5B6B3A', '#F7DCC0', '#F0E2C8', '#2A1D12', ['#F3E5D0', '#7C2338']),
  P('Wisteria arch', '#E9E4F3', '#9A7FD1', '#6B8A55', '#D9CBF2', '#33264D', '#CFC4E6', ['#C6A6E4', '#6E7FD0']),
  P('Orchid house', '#0F1C1A', '#D35CA6', '#4C7F55', '#F8D3E8', '#F4EEF2', '#1E3A33', ['#F2E3EE', '#E9B44C']),
  P('October', '#2A1710', '#D9682B', '#7A6A34', '#F6C98A', '#F7E8D2', '#4A2A18', ['#A62B1F', '#E7B13C']),
  P('Alpine morning', '#DCE8EE', '#4F7FD0', '#5B8757', '#FFFFFF', '#1F3340', '#BFD6E2', ['#F3C63F', '#F4F1FA']),
  P('Koi pond', '#0F2E30', '#F0B7C4', '#5E8F6A', '#FFF0F2', '#EEF6EE', '#1D4A48', ['#F6EFE2', '#E8743B']),
  P('Rainy window', '#1A2230', '#E5788A', '#5F7F74', '#F7D5D8', '#EEF1F5', '#2C3A4E', ['#F0B45A', '#7FA0D0']),
  P('Old forest', '#0E1712', '#E9E2CC', '#55783F', '#FFFFFF', '#EDEBDC', '#22382A', ['#C98B5A', '#9DB4C8']),
  P('Snowdrop', '#E6EEF3', '#FDFEFE', '#5F8A63', '#DDE9D8', '#22343F', '#CBDCE6', ['#DCE7F5', '#F2E7A8']),
  P('Midnight moth', '#0B0E18', '#EDE7D3', '#4A6353', '#FFF8DE', '#ECE8DA', '#1C2236', ['#B9A7D8', '#D9C27A']),
  P('Desert bloom', '#F0D9BE', '#E3487A', '#6E8560', '#FFD5C2', '#42251B', '#E4BE97', ['#F29A3F', '#F6E9D8']),
  P('Seaside thrift', '#DCEAEA', '#DB7FA4', '#6F8F6C', '#F9DDE7', '#24383D', '#BCD5D6', ['#F5F3EA', '#6C8FC2']),
  P('Olive grove', '#E7E3CF', '#F4F1E4', '#7E8C5A', '#D9CF9C', '#34361F', '#CFCBA9', ['#4B4A5E', '#C9B45A']),
  P('Magnolia', '#E9E0E2', '#F1DDE2', '#6A4C3C', '#C77C97', '#3B2530', '#D3C3C9', ['#FFFFFF', '#B7688A'], '#7A9360'),
  P('Tropic night', '#07181A', '#F0533F', '#2F7F5E', '#FFC9A0', '#F1F5EA', '#103236', ['#F2A72E', '#C93C8A']),
  P('Lavender rows', '#EFE6EE', '#7E67C4', '#7F9470', '#C9BCEB', '#322748', '#DCCBDD', ['#A98BDC', '#F0C85A']),
  P('Frosted rose', '#DEE6EC', '#C65B73', '#6D8577', '#F6E3E7', '#2C3440', '#C2CFDA', ['#EFD0D6', '#9FB6C9'])
];
export const PALETTE_COUNT = PALETTES.length;
/**
 * The palettes the picker shows, split by ground and in display order (indices into PALETTES).
 * Every other preset stays valid for saved settings and share links, it is only left out of the picker.
 * Never reorder or delete PALETTES: settings store the index.
 */
export const PICKER_PALETTES = {
  dark: [71, 72, 74, 77, 78, 80, 81, 83, 84, 85, 87, 92, 69, 54, 59, 65, 68, 70, 63, 50, 31, 33, 38, 41],
  light: [73, 75, 76, 79, 82, 86, 88, 89, 90, 91, 93, 94, 49, 51, 52, 61, 56, 26, 12, 13, 58, 36, 67, 60]
} as const satisfies { dark: readonly number[]; light: readonly number[] };
/** dark ground first, then light */
export const PICKER_PALETTE_IDS: readonly number[] = [...PICKER_PALETTES.dark, ...PICKER_PALETTES.light];
/** presets that stay valid but are not offered in the picker */
export const HIDDEN_PALETTES: ReadonlySet<number> = new Set(PALETTES.map((_, i) => i).filter(i => !PICKER_PALETTE_IDS.includes(i)));
export const CUSTOM_PALETTE = 100; // index of the user palette (kept clear of the preset range)
export const RANDOM_PALETTE = 101;
const hsl = (h: number, s: number, l: number) => {
  s /= 100; l /= 100; const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${x(f(0))}${x(f(8))}${x(f(4))}`.toUpperCase();
};
/** harmonious random palette; dark or light ground chosen by the seed */
export function randomPalette(seed: number): Palette {
  const r = rng(seed * 2654435761 + 17), h = r() * 360, dark = r() < 0.6, mode = Math.floor(r() * 3);
  const fh = h, sh = (h + (mode === 0 ? 180 : mode === 1 ? 150 : 90) + (r() - 0.5) * 30 + 360) % 360;
  const bg = dark ? hsl(h + 200, 35 + r() * 25, 5 + r() * 10) : hsl(h + 30, 25 + r() * 25, 88 + r() * 7);
  return { n: 'Random', bg, bg2: dark ? hsl(h + 200, 40, 14) : hsl(h + 30, 30, 80), flower: hsl(fh, 46 + r() * 26, dark ? 66 : 52), stem: hsl(sh, 26 + r() * 24, dark ? 62 : 36), line: hsl(fh, 90, dark ? 85 : 90), text: dark ? '#FFFFFF' : '#111111' };
}
