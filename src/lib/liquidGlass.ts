import { useSyncExternalStore } from "react";

/* ---------- Rim lens ---------- */

type Corner = "tl" | "tr" | "br" | "bl";
type Side = "top" | "right" | "bottom" | "left";
export type Radii = Record<Corner, number>;

const MAP_DENSITY = 2;
const NEUTRAL = 128;
const SVG_NS = "http://www.w3.org/2000/svg";

export const LENS_MIN_SIZE = 32;

export function rimWidth(width: number, height: number) {
  return Math.max(4, Math.min(44, Math.min(width, height) / 3.5));
}

/** How far inward a point `d` from the edge looks, for a slab with a rim of width `rim`. */
export function rimBend(d: number, rim: number) {
  return d >= rim ? 0 : 1.1 * rim * (1 - Math.max(0, d) / rim) ** 2.6;
}

/** Scale for feDisplacementMap: twice the largest offset, so a full channel swing spans it. */
export const lensScale = (rim: number) => 2 * rimBend(0, rim);

/** Radii as CSS draws them: scaled down together when adjacent corners would overlap. */
export function clampRadii(width: number, height: number, radii: Radii): Radii {
  const f = Math.min(1,
    width / Math.max(1e-6, radii.tl + radii.tr), width / Math.max(1e-6, radii.bl + radii.br),
    height / Math.max(1e-6, radii.tl + radii.bl), height / Math.max(1e-6, radii.tr + radii.br));
  return { tl: radii.tl * f, tr: radii.tr * f, br: radii.br * f, bl: radii.bl * f };
}

let support: boolean | undefined;
/** Only Chromium draws url() in backdrop-filter; Firefox and Safari parse it and draw nothing. */
export function lensSupported() {
  if (support !== undefined) return support;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  support = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("backdrop-filter", "url(#a)") &&
    !CSS.supports("-moz-appearance", "none") && (brands?.some(({ brand }) => brand === "Chromium") ?? /(?:Chrome|Chromium)\//.test(navigator.userAgent));
  return support;
}

const encode = (offset: number, scale: number) => Math.max(0, Math.min(255, Math.round(NEUTRAL + offset / scale * 255)));

function paint(width: number, height: number, offsetAt: (x: number, y: number) => [number, number], scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * MAP_DENSITY));
  canvas.height = Math.max(1, Math.round(height * MAP_DENSITY));
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(canvas.width, canvas.height);
  for (let py = 0; py < canvas.height; py++) {
    for (let px = 0; px < canvas.width; px++) {
      const [dx, dy] = offsetAt((px + 0.5) / MAP_DENSITY, (py + 0.5) / MAP_DENSITY);
      const i = 4 * (py * canvas.width + px);
      image.data[i] = encode(dx, scale);
      image.data[i + 1] = encode(dy, scale);
      image.data[i + 2] = NEUTRAL;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

/** Offset inside a top-left tile, along the inward normal of the CSS corner. */
function cornerOffset(x: number, y: number, radius: number, rim: number, exponent = 2): [number, number] {
  if (x < radius && y < radius) {
    const nx = radius - x;
    const ny = radius - y;
    if (exponent !== 2) {
      // Closest point on the same quarter-superellipse as the CSS outline.
      const curve = (angle: number) => [radius * Math.cos(angle) ** (2 / exponent), radius * Math.sin(angle) ** (2 / exponent)];
      const distanceAt = (angle: number) => {
        const [cx, cy] = curve(angle);
        return Math.hypot(cx - nx, cy - ny);
      };
      let lo = 0, hi = Math.PI / 2;
      for (let i = 0; i < 18; i++) {
        const third = (hi - lo) / 3;
        if (distanceAt(lo + third) < distanceAt(hi - third)) hi -= third;
        else lo += third;
      }
      const [cx, cy] = curve((lo + hi) / 2);
      const gx = (cx / radius) ** (exponent - 1), gy = (cy / radius) ** (exponent - 1);
      const inside = (nx / radius) ** exponent + (ny / radius) ** exponent <= 1;
      const bend = rimBend(inside ? Math.hypot(cx - nx, cy - ny) : 0, rim) / Math.hypot(gx, gy);
      return [bend * gx, bend * gy];
    }
    const distance = Math.hypot(nx, ny) || 1;
    const bend = rimBend(radius - distance, rim);
    return [bend * nx / distance, bend * ny / distance];
  }
  return x < y ? [rimBend(x, rim), 0] : [0, rimBend(y, rim)];
}

const maps = new Map<string, Promise<string>>();
function cached(key: string, build: () => string) {
  let map = maps.get(key);
  if (!map) {
    map = (async () => {
      const url = build();
      const image = new Image();
      image.src = url;
      await image.decode();
      return url;
    })();
    maps.set(key, map);
  }
  return map;
}

function cornerMap(corner: Corner, radius: number, rim: number, exponent: number) {
  const size = Math.ceil(Math.max(radius, rim));
  return cached(`c:${corner}:${radius}:${rim}:${exponent}`, () => paint(size, size, (x, y) => {
    const flipX = corner === "tr" || corner === "br";
    const flipY = corner === "bl" || corner === "br";
    const [dx, dy] = cornerOffset(flipX ? size - x : x, flipY ? size - y : y, radius, rim, exponent);
    return [flipX ? -dx : dx, flipY ? -dy : dy];
  }, lensScale(rim)));
}

function sideMap(side: Side, rim: number) {
  const across = side === "top" || side === "bottom";
  return cached(`s:${side}:${rim}`, () => paint(across ? 1 : rim, across ? rim : 1, (x, y) => {
    if (side === "top") return [0, rimBend(y, rim)];
    if (side === "bottom") return [0, -rimBend(rim - y, rim)];
    if (side === "left") return [rimBend(x, rim), 0];
    return [-rimBend(rim - x, rim), 0];
  }, lensScale(rim)));
}

let lensCount = 0;
const CORNERS: Corner[] = ["tl", "tr", "br", "bl"];
const SIDES: Side[] = ["top", "right", "bottom", "left"];
const CHANNELS = [
  { name: "r", matrix: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { name: "g", matrix: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { name: "b", matrix: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" },
];

function create<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

/**
 * A rim lens for one surface: its own <svg> and filter id, a displacement map assembled from
 * cached corner and edge tiles, and a three-pass color split. Resizing moves the tiles; only a
 * new radius or rim width loads different ones.
 */
export class GlassLens {
  readonly id = `glass-lens-${++lensCount}`;
  private svg = create("svg", { width: 0, height: 0, "aria-hidden": "true", focusable: "false" });
  private filter = create("filter", {
    id: this.id, x: 0, y: 0, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse",
    "color-interpolation-filters": "sRGB",
  });
  private flood = create("feFlood", { "flood-color": `rgb(${NEUTRAL} ${NEUTRAL} ${NEUTRAL})`, result: "flat" });
  private corners = Object.fromEntries(CORNERS.map((c) => [c, create("feImage", { preserveAspectRatio: "none", result: c })])) as Record<Corner, SVGFEImageElement>;
  private sides = Object.fromEntries(SIDES.map((s) => [s, create("feImage", { preserveAspectRatio: "none", result: s })])) as Record<Side, SVGFEImageElement>;
  private passes: SVGFEDisplacementMapElement[] = [];
  private key = "";
  private version = 0;

  constructor(private split = 0.15) {
    Object.assign(this.svg.style, { position: "absolute", width: "0", height: "0", overflow: "hidden", pointerEvents: "none" });
    const merge = create("feMerge", { result: "map" });
    for (const input of ["flat", ...SIDES, ...CORNERS]) merge.append(create("feMergeNode", { in: input }));
    this.filter.append(this.flood, ...SIDES.map((s) => this.sides[s]), ...CORNERS.map((c) => this.corners[c]), merge);
    CHANNELS.forEach(({ name, matrix }) => {
      const pass = create("feDisplacementMap", { in: "SourceGraphic", in2: "map", xChannelSelector: "R", yChannelSelector: "G", result: `d${name}` });
      this.passes.push(pass);
      this.filter.append(pass, create("feColorMatrix", { in: `d${name}`, type: "matrix", values: matrix, result: name }));
    });
    this.filter.append(create("feBlend", { in: "r", in2: "g", mode: "screen", result: "rg" }), create("feBlend", { in: "rg", in2: "b", mode: "screen" }));
    this.svg.append(this.filter);
    document.body.append(this.svg);
  }

  /** Resolves true once the maps for this size are decoded and in place. */
  async layout(width: number, height: number, radii: Radii, shape = "round"): Promise<boolean> {
    const parameter = /^superellipse\(([+-]?(?:\d+\.?\d*|\.\d+))\)$/.exec(shape);
    const exponent = shape === "round" ? 2 : shape === "squircle" ? 4 : shape === "bevel" ? 1 : parameter ? 2 ** Number(parameter[1]) : 0;
    // Unknown, concave or mixed corner shapes retain CSS glass rather than a mismatched lens.
    if (exponent < 1 || exponent > 32) return false;
    const rim = Math.round(rimWidth(width, height));
    const r = clampRadii(width, height, radii);
    const round = { tl: Math.round(r.tl), tr: Math.round(r.tr), br: Math.round(r.br), bl: Math.round(r.bl) };
    const key = `${rim}|${round.tl}|${round.tr}|${round.br}|${round.bl}|${exponent}`;
    const version = ++this.version;
    if (key !== this.key) {
      const [corners, sides] = await Promise.all([
        Promise.all(CORNERS.map((c) => cornerMap(c, round[c], rim, exponent))),
        Promise.all(SIDES.map((s) => sideMap(s, rim))),
      ]);
      if (version !== this.version) return false;
      CORNERS.forEach((c, i) => this.corners[c].setAttribute("href", corners[i]));
      SIDES.forEach((s, i) => this.sides[s].setAttribute("href", sides[i]));
      const scale = lensScale(rim);
      const split = this.split * Math.min(1, 22 / rim);
      this.passes.forEach((pass, i) => pass.setAttribute("scale", String(scale * [1 + split, 1, 1 - split][i])));
      this.key = key;
    }
    const t = Object.fromEntries(CORNERS.map((c) => [c, Math.ceil(Math.max(round[c], rim))])) as Record<Corner, number>;
    const place = (node: SVGElement, x: number, y: number, w: number, h: number) => {
      node.setAttribute("x", String(x)); node.setAttribute("y", String(y));
      node.setAttribute("width", String(Math.max(0, w))); node.setAttribute("height", String(Math.max(0, h)));
    };
    place(this.filter, 0, 0, width, height);
    place(this.flood, 0, 0, width, height);
    place(this.sides.top, t.tl, 0, width - t.tl - t.tr, rim);
    place(this.sides.bottom, t.bl, height - rim, width - t.bl - t.br, rim);
    place(this.sides.left, 0, t.tl, rim, height - t.tl - t.bl);
    place(this.sides.right, width - rim, t.tr, rim, height - t.tr - t.br);
    place(this.corners.tl, 0, 0, t.tl, t.tl);
    place(this.corners.tr, width - t.tr, 0, t.tr, t.tr);
    place(this.corners.br, width - t.br, height - t.br, t.br, t.br);
    place(this.corners.bl, 0, height - t.bl, t.bl, t.bl);
    return true;
  }

  dispose() {
    this.version++;
    this.svg.remove();
  }
}

/* ---------- Adapting to what is behind ---------- */

export type Rgb = readonly [number, number, number];
export type GlassInk = "light" | "dark";
export type BackdropReading = { luminance: number; texture: number; chroma: number };
export type GlassDecision = { ink: GlassInk; density: number; saturation: number };

export const luminance = ([r, g, b]: Rgb) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Reads a 5 × 3 grid, dropping the two darkest and two brightest points. */
export function readBackdrop(points: Rgb[]): BackdropReading {
  const sorted = [...points].sort((a, b) => luminance(a) - luminance(b));
  const kept = sorted.length > 4 ? sorted.slice(2, -2) : sorted;
  const average = [0, 1, 2].map((c) => kept.reduce((sum, p) => sum + p[c], 0) / kept.length) as unknown as Rgb;
  return {
    luminance: luminance(average),
    texture: luminance(kept[kept.length - 1]) - luminance(kept[0]),
    chroma: (Math.max(...average) - Math.min(...average)) / 255,
  };
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export function decideGlass(reading: BackdropReading, previous: GlassInk | undefined, dark: boolean, sharedInk?: GlassInk): GlassDecision {
  let ink: GlassInk;
  if (dark) ink = "light";
  else if (sharedInk) ink = sharedInk;
  else if (previous === "light") ink = reading.luminance > 0.55 ? "dark" : "light";
  else if (previous === "dark") ink = reading.luminance < 0.45 ? "light" : "dark";
  else ink = reading.luminance < 0.5 ? "light" : "dark";
  const closeness = 1 - Math.abs(reading.luminance - (ink === "light" ? 1 : 0));
  return {
    ink,
    density: clamp01(0.55 * closeness + 0.7 * reading.texture + 0.3 * reading.chroma),
    saturation: Math.max(0.45, 1 - 0.75 * reading.chroma),
  };
}

/** Contrast is checked on the untrimmed samples, including highlights omitted from ink selection. */
export function contrastFloor(points: Rgb[], decision: GlassDecision, dark: boolean, secondary: boolean, danger: boolean) {
  const light = decision.ink === "light";
  const tint: Rgb = dark ? [20, 20, 24] : light ? [16, 18, 22] : [255, 255, 255];
  const ink: Rgb = light ? [255, 255, 255] : [0, 0, 0];
  const secondaryInk: Rgb = light ? [235, 235, 245] : [60, 60, 67];
  const dangerInk: Rgb = light ? [255, 138, 126] : [184, 30, 30];
  const sat = decision.saturation * (dark ? 1.6 : light ? 1.7 : 1.8);
  const brightness = dark ? 0.8 : light ? 0.85 : 1.06;
  const filtered = points.map(rgb => {
    const gray = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
    return rgb.map(c => Math.max(0, Math.min(255, gray + (c - gray) * sat)) * brightness);
  });
  function relative(rgb: number[]) {
    const [r, g, b] = rgb.map(c => {
      const value = Math.min(1, c / 255);
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  }
  function passes(alpha: number) {
    return filtered.every(rgb => {
      // Include the brightest part of the inner highlight under light lettering.
      const sheen = light ? .10 : 0;
      const bg = rgb.map((v, i) => (v * (1 - alpha) + tint[i] * alpha) * (1 - sheen) + 255 * sheen);
      const base = relative(bg) + .05;
      const legible = (color: Rgb, opacity: number) => {
        const text = relative(bg.map((v, i) => v + opacity * (color[i] - v))) + .05;
        return Math.max(text / base, base / text) >= 4.5;
      };
      return legible(ink, light ? .94 : .86) && (!secondary || legible(secondaryInk, light ? .64 : .7))
        && (!danger || legible(dangerInk, 1));
    });
  }
  const thin = dark ? .16 : light ? .10 : .06;
  const dense = dark ? .38 : light ? .30 : .22;
  let lo = thin + (dense - thin) * decision.density;
  if (passes(lo)) return 0;
  let hi = 1;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (passes(mid)) hi = mid; else lo = mid;
  }
  return Math.ceil(hi * 100) / 100;
}

/** For backgrounds that cannot be read (live video, cross-origin content). */
export function fallbackGlass(dark: boolean): GlassDecision {
  return { ink: dark ? "light" : "dark", density: 1, saturation: 1 };
}

const INK_KEY = "vlife-glass-ink";
export function rememberedInk(key = ""): GlassInk | undefined {
  try {
    const value = localStorage.getItem(INK_KEY + key);
    return value === "light" || value === "dark" ? value : undefined;
  } catch { return undefined; }
}
export function rememberInk(ink: GlassInk, key = "") {
  try { localStorage.setItem(INK_KEY + key, ink); } catch { /* Next load opens in the theme's ink. */ }
}

type Overlay = { top: readonly [number, number, number, number]; bottom: readonly [number, number, number, number] };

/**
 * Samples an element painted with `background: <vertical gradient overlay>, url(src) center / cover`,
 * following the element's current transform.
 */
export function createImageBackdrop(element: () => HTMLElement | null, src: string, overlay?: Overlay) {
  let pixels: { data: Uint8ClampedArray; width: number; height: number; natural: [number, number] } | undefined;
  const ready = (async () => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const width = 256;
    const height = Math.max(1, Math.round(width * image.naturalHeight / image.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, width, height);
    pixels = { data: context.getImageData(0, 0, width, height).data, width, height, natural: [image.naturalWidth, image.naturalHeight] };
  })().catch(() => undefined);

  return {
    ready,
    bounds: () => element()?.getBoundingClientRect(),
    sample(x: number, y: number, box: DOMRect): Rgb | null {
      if (!pixels || !box?.width || !box.height) return null;
      const [iw, ih] = pixels.natural;
      const scale = Math.max(box.width / iw, box.height / ih);
      const u = (x - box.left - (box.width - iw * scale) / 2) / (iw * scale);
      const v = (y - box.top - (box.height - ih * scale) / 2) / (ih * scale);
      const px = Math.max(0, Math.min(pixels.width - 1, Math.floor(u * pixels.width)));
      const py = Math.max(0, Math.min(pixels.height - 1, Math.floor(v * pixels.height)));
      const i = 4 * (py * pixels.width + px);
      let rgb: [number, number, number] = [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]];
      if (overlay) {
        const t = Math.max(0, Math.min(1, (y - box.top) / box.height));
        const mix = (c: number) => overlay.top[c] + (overlay.bottom[c] - overlay.top[c]) * t;
        const alpha = mix(3);
        rgb = rgb.map((value, c) => value * (1 - alpha) + mix(c) * alpha) as [number, number, number];
      }
      return rgb;
    },
  };
}
export type GlassBackdrop = ReturnType<typeof createImageBackdrop>;

/* ---------- Tint settings ---------- */

export type GlassTheme = "light" | "dark";
const TINT_KEYS: Record<GlassTheme, string> = { light: "vlife-glass-tint-light", dark: "vlife-glass-tint-dark" };
const tintListeners = new Set<() => void>();

function readTint(theme: GlassTheme) {
  try {
    const value = Number(localStorage.getItem(TINT_KEYS[theme]));
    return localStorage.getItem(TINT_KEYS[theme]) !== null && Number.isFinite(value) ? Math.max(0, Math.min(1.5, value)) : 1;
  } catch { return 1; }
}
const tints: Record<GlassTheme, number> = { light: 1, dark: 1 };

function applyTint(theme: GlassTheme) {
  document.documentElement.style.setProperty(`--glass-user-tint-${theme}`, String(tints[theme]));
}

export function installGlassTint() {
  for (const theme of ["light", "dark"] as const) {
    tints[theme] = readTint(theme);
    applyTint(theme);
  }
}

export function setGlassTint(theme: GlassTheme, value: number) {
  const next = Math.max(0, Math.min(1.5, Math.round(value * 100) / 100));
  if (next === tints[theme]) return;
  tints[theme] = next;
  try { localStorage.setItem(TINT_KEYS[theme], String(next)); } catch { /* Keep the value for this session. */ }
  applyTint(theme);
  tintListeners.forEach((listener) => listener());
}

function subscribeTint(listener: () => void) {
  tintListeners.add(listener);
  return () => { tintListeners.delete(listener); };
}

export function useGlassTint(theme: GlassTheme) {
  return useSyncExternalStore(subscribeTint, () => tints[theme], () => 1);
}
