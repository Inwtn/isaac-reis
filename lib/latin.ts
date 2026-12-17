// The name, drawn as a calligrapher would write it with a brush: each letter is a list of strokes, in order,
// on a grid 100 units tall (baseline at 80, x-height near 38). w is the letter's advance.
export const LETTERS: Record<string, { w: number; s: string[] }> = {
  I: { w: 50, s: ['M10,12 C20,8 34,7 46,10', 'M28,10 C28,34 27,58 26,80', 'M8,80 C20,78 34,77 46,80'] },
  s: { w: 50, s: ['M44,44 C36,33 16,35 17,48 C18,60 44,57 45,70 C46,83 22,86 10,76'] },
  a: { w: 56, s: ['M46,46 C40,33 16,36 14,58 C12,79 36,84 46,64', 'M48,38 C47,52 47,68 54,81'] },
  c: { w: 50, s: ['M46,46 C38,33 14,38 14,58 C14,80 38,85 50,72'] },
  A: { w: 70, s: ['M8,81 C17,56 26,30 35,5', 'M35,5 C43,30 52,56 64,81', 'M20,58 C30,55 42,54 54,56'] },
  l: { w: 30, s: ['M17,3 C17,30 16,58 22,81'] },
  m: { w: 72, s: ['M10,40 C10,54 10,67 10,81', 'M10,50 C15,36 34,34 34,50 C34,62 34,72 34,81', 'M34,50 C40,36 58,34 58,50 C58,62 58,72 62,81'] },
  e: { w: 52, s: ['M14,58 C28,59 44,56 44,48 C44,35 16,35 14,57 C12,77 36,87 48,72'] },
  i: { w: 28, s: ['M15,41 C15,55 15,67 18,81', 'M13,22 C16,24 17,27 15,30'] },
  d: { w: 58, s: ['M44,48 C38,34 14,38 13,58 C12,79 36,84 46,64', 'M48,3 C48,30 47,58 54,81'] },
};
export function layoutName(lines: string[], x: number, y: number, size: number, indent = 0.6) {
  const u = size / 100; const out: { d: string; ox: number; oy: number; u: number }[] = [];
  lines.forEach((ln, li) => { let cx = x + (li ? indent * size : 0); const cy = y + li * size * 0.98;
    [...ln].forEach((ch) => { const L = LETTERS[ch]; if (!L) { cx += 30 * u; return; } L.s.forEach((d) => out.push({ d, ox: cx, oy: cy, u })); cx += (L.w - 2) * u; }); });
  return out;
}
