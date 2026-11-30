import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const layout = JSON.parse(readFileSync(new URL("../layouts/agent-office.json", import.meta.url), "utf8"));
const themeUrl = new URL("../themes/agent-office.json", import.meta.url);
const theme = existsSync(themeUrl) ? JSON.parse(readFileSync(themeUrl, "utf8")) : null;

// 터미널 색: themes 파일이 있으면 그것, 없으면 레이아웃 root colors
const term = theme
  ? { background: theme.background, foreground: theme.foreground, ansi: theme.ansi }
  : { background: layout.colors?.background, foreground: layout.colors?.foreground, ansi: Array.from({ length: 16 }, (_, i) => layout.colors?.[`ansi${i}`]) };

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("layout look: colors are #rrggbb", () => {
  const all = [...Object.values(layout.colors ?? {}), ...(theme ? [theme.background, theme.foreground, theme.selection, theme.cursor, ...theme.ansi, ...Object.values(theme.colors ?? {})] : [])].filter((v) => v !== undefined);
  assert.ok(all.length >= 16, "colors are defined");
  for (const c of all) assert.match(c, HEX);
});

test("layout look: terminal text is readable", () => {
  assert.equal(term.ansi.length, 16);
  assert.ok(ratio(term.foreground, term.background) >= 7, "foreground");
  term.ansi.forEach((c, i) => {
    if (i === 0) return;
    const min = i === 8 ? 3 : 4.5;
    assert.ok(ratio(c, term.background) >= min, `ansi${i} ${c} ${ratio(c, term.background).toFixed(2)} < ${min}`);
  });
});

test("layout look: ui font ships with the mod", () => {
  assert.equal(layout.ui_font, "DotGothic16");
  assert.ok(existsSync(new URL("../mods/agent-office/fonts/DotGothic16-Regular.ttf", import.meta.url)));
  assert.ok(existsSync(new URL("../mods/agent-office/fonts/OFL.txt", import.meta.url)));
});

const nodes = [];
(function walk(n) { nodes.push(n); (n.children ?? []).forEach(walk); })(layout);

test("layout paint: images exist", () => {
  const imgs = nodes.map((n) => n.background?.image).filter(Boolean);
  assert.ok(imgs.length >= 1, "at least one background image");
  for (const p of imgs) assert.ok(existsSync(new URL("../" + p, import.meta.url)), p); // paths are relative to ~/.config/herdr-app, same layout as the repo
});

test("layout paint: panes are framed", () => {
  const pane = nodes.find((n) => n.content?.tab)?.content.pane;
  assert.ok(pane.border && pane.focus);
  assert.notEqual(pane.border.color, pane.focus.color);
});
