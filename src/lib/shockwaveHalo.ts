export type HaloPaletteName = "aurora" | "halo" | "frost" | "spark";
export type RGB = readonly [number, number, number];
export type HaloPalette = readonly [RGB, RGB, RGB, RGB];
export type HaloOrigin =
  | { kind: "bottom" }
  | { kind: "point"; x: number; y: number };

export const HALO_PALETTES: Record<HaloPaletteName, { dark: HaloPalette; light: HaloPalette }> = {
  aurora: {
    dark: [
      [80, 140, 255],
      [160, 110, 255],
      [255, 110, 180],
      [255, 190, 140],
    ],
    light: [
      [110, 150, 255],
      [180, 130, 255],
      [255, 130, 190],
      [255, 180, 120],
    ],
  },
  halo: {
    dark: [
      [255, 150, 60],
      [255, 190, 70],
      [255, 225, 120],
      [255, 245, 210],
    ],
    light: [
      [255, 140, 50],
      [255, 175, 60],
      [245, 200, 80],
      [255, 225, 150],
    ],
  },
  frost: {
    dark: [
      [80, 220, 175],
      [70, 195, 225],
      [180, 240, 150],
      [235, 255, 245],
    ],
    light: [
      [40, 190, 150],
      [50, 170, 210],
      [140, 210, 90],
      [180, 235, 215],
    ],
  },
  spark: {
    dark: [
      [140, 100, 255],
      [200, 130, 255],
      [255, 200, 110],
      [255, 235, 170],
    ],
    light: [
      [130, 95, 240],
      [185, 125, 245],
      [245, 185, 80],
      [250, 215, 120],
    ],
  },
};

export const HALO_DURATION_MS = 1000;
export const HALO_REDUCED_DURATION_MS = 600;
export const HALO_START_RADIUS = 650;
export const HALO_POINT_START_RADIUS = 24;
export const HALO_OPEN_DELAY_MS = 40;
export const PILL_DIP_MS = 90;
export const PILL_SPRING_MS = 580;
export const PILL_EDGE_MS = 900;
export const PILL_CLOSE_MS = 320;

const GROWTH_DENOM = 1 - Math.pow(2, -9);

/** Computes how much the circle must grow from startRadius to sweep cleanly past the top corners of the viewport. */
export function haloGrowthForViewport(width: number, height: number, startRadius = HALO_START_RADIUS): number {
  const farthestCorner = Math.hypot(width * 0.5, height + startRadius);
  return Math.max(800, farthestCorner - startRadius + 240);
}

/**
 * Resolves the circle center, start radius, and growth distance for a given origin:
 * - "bottom" (default): centered below the bottom edge so the wavefront enters as a broad gentle arc.
 * - "point": centered on a point inside the viewport (e.g. a button), starting at 24px and sweeping past the farthest corner.
 */
export function resolveHaloGeometry(
  width: number,
  height: number,
  origin: HaloOrigin = { kind: "bottom" },
): { cx: number; cy: number; startRadius: number; growth: number } {
  if (origin.kind === "point") {
    const cx = origin.x;
    const cy = origin.y;
    const startRadius = HALO_POINT_START_RADIUS;
    const farthestCorner = Math.max(
      Math.hypot(cx, cy),
      Math.hypot(width - cx, cy),
      Math.hypot(cx, height - cy),
      Math.hypot(width - cx, height - cy),
    );
    return {
      cx,
      cy,
      startRadius,
      growth: Math.max(400, farthestCorner - startRadius + 240),
    };
  }

  return {
    cx: width * 0.5,
    cy: height + HALO_START_RADIUS,
    startRadius: HALO_START_RADIUS,
    growth: haloGrowthForViewport(width, height, HALO_START_RADIUS),
  };
}

/** Radius curve: very fast at first, slow near the far edge. */
export function haloRadius(t: number, startRadius = HALO_START_RADIUS, growth = 800): number {
  const clamped = Math.max(0, Math.min(1, t));
  return startRadius + growth * ((1 - Math.pow(2, -9 * clamped)) / GROWTH_DENOM);
}

/** Strength envelope: ramps up in first 3% and fades smoothly over the slow tail. */
export function haloStrength(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return Math.min(1, clamped / 0.03) * (1 - Math.pow(clamped, 2.2));
}

/** Spring curve for the bottom pill opening into the AI card. */
export function pillSpringProgress(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-8 * t) * Math.cos(6 * t);
}

function drawRoundedStroke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.stroke();
}

/**
 * Captures a second mask texture containing only visible 1px borders, card outlines,
 * and dividers drawn white on black (no text, icons, images, fills, or shadows).
 */
export function captureViewportLinesMask(width: number, height: number, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.scale(dpr, dpr);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#ffffff";

  const selector = [
    ".card-premium",
    ".auth-bento-card",
    ".welcome-glass-surface",
    ".life-stage",
    ".dashboard-metrics",
    ".warehouse-project-group",
    "header",
    "aside",
    "hr",
  ].join(",");

  const elements = document.querySelectorAll<HTMLElement>(selector);
  const limit = Math.min(elements.length, 64);
  for (let i = 0; i < limit; i++) {
    const el = elements[i];
    if (el.closest("[data-ai-overlay-root]")) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 1) continue;
    if (rect.bottom < 0 || rect.top > height || rect.right < 0 || rect.left > width) continue;

    ctx.lineWidth = 1;
    if (el.tagName === "HR") {
      ctx.beginPath();
      ctx.moveTo(rect.left, rect.top + 0.5);
      ctx.lineTo(rect.right, rect.top + 0.5);
      ctx.stroke();
    } else if (el.tagName === "HEADER") {
      ctx.beginPath();
      ctx.moveTo(rect.left, rect.bottom - 0.5);
      ctx.lineTo(rect.right, rect.bottom - 0.5);
      ctx.stroke();
    } else if (el.tagName === "ASIDE") {
      ctx.beginPath();
      ctx.moveTo(rect.right - 0.5, rect.top);
      ctx.lineTo(rect.right - 0.5, rect.bottom);
      ctx.stroke();
    } else {
      drawRoundedStroke(ctx, rect.left + 0.5, rect.top + 0.5, rect.width - 1, rect.height - 1, 8);
    }
  }

  return canvas;
}

export interface ViewportSnapshot {
  sharpCanvas: HTMLCanvasElement;
  blurCanvas: HTMLCanvasElement;
}

function createBlurredCopy(source: HTMLCanvasElement, dpr: number): HTMLCanvasElement {
  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = source.width;
  blurCanvas.height = source.height;
  const ctx = blurCanvas.getContext("2d");
  if (!ctx) return source;
  ctx.filter = `blur(${Math.round(12 * dpr)}px) saturate(115%)`;
  ctx.drawImage(source, 0, 0);
  return blurCanvas;
}

/**
 * Captures the viewport ONLY when instant GPU HTML-in-Canvas (`drawElementImage`) is available.
 * Avoids main-thread DOM serialization (`modern-screenshot`) which stalls click-to-animate by 300-600ms.
 * When unavailable, returns null immediately (< 1ms) so WebGL2 renders the zero-stall GPU halo + glints
 * synchronized with the GPU-composited backdrop blur.
 */
export async function captureViewportSnapshot(
  width: number,
  height: number,
  dpr: number,
): Promise<ViewportSnapshot | null> {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const root = document.getElementById("root") ?? document.body;
  if (!root) return null;

  try {
    const probe = document.createElement("canvas");
    probe.width = Math.max(1, Math.round(width * dpr));
    probe.height = Math.max(1, Math.round(height * dpr));
    const ctx = probe.getContext("2d") as (CanvasRenderingContext2D & {
      drawElementImage?: (el: Element, x: number, y: number, w: number, h: number) => void;
    }) | null;
    if (ctx && typeof ctx.drawElementImage === "function") {
      ctx.scale(dpr, dpr);
      ctx.drawElementImage(root, 0, 0, width, height);
      return { sharpCanvas: probe, blurCanvas: createBlurredCopy(probe, dpr) };
    }
  } catch {
    // Fallback to zero-stall transparent WebGL2 halo pass
  }

  return null;
}

export const HALO_VERTEX_SHADER = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const HALO_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uPageTex;
uniform sampler2D uBlurTex;
uniform sampler2D uLinesTex;
uniform vec2 uSize;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uStrength;
uniform float uIsDark;
uniform float uHasSnapshot;
uniform float uSweepOnly;
uniform vec3 uRing0;
uniform vec3 uRing1;
uniform vec3 uRing2;
uniform vec3 uRing3;
uniform vec4 uOverlayTint;

vec3 samplePage(vec2 px, float blurMix) {
  vec2 uv = clamp(px / uSize, vec2(0.001), vec2(0.999));
  vec3 sharp = texture(uPageTex, uv).rgb;
  vec3 blurred = texture(uBlurTex, uv).rgb;
  vec3 blurredTinted = mix(blurred, uOverlayTint.rgb, uOverlayTint.a);
  return mix(sharp, blurredTinted, blurMix);
}

void main() {
  vec2 pos = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y);
  vec2 delta = pos - uCenter;
  float dist = length(delta);
  vec2 dir = dist > 0.0001 ? delta / dist : vec2(0.0, -1.0);

  // Section 3: Four broad rings across w = 110px
  float w = 110.0;
  float x = (dist - uRadius) / w;
  float w0 = exp(-pow((x - (-1.5)) / 0.8, 2.0));
  float w1 = exp(-pow((x - (-0.5)) / 0.8, 2.0));
  float w2 = exp(-pow((x - ( 0.5)) / 0.8, 2.0));
  float w3 = exp(-pow((x - ( 1.5)) / 0.8, 2.0));
  float wSum = max(0.0001, w0 + w1 + w2 + w3);
  vec3 ring = (uRing0 * w0 + uRing1 * w1 + uRing2 * w2 + uRing3 * w3) / wSum;
  float alpha = uStrength * exp(-1.1 * pow(x / 2.0, 2.0));

  float dLeft = pos.x;
  float dRight = uSize.x - pos.x;
  float dTop = pos.y;
  float dBottom = uSize.y - pos.y;

  // Fallback transparent halo-only mode when snapshot is unavailable
  if (uHasSnapshot < 0.5) {
    vec2 lineUv = clamp(pos / uSize, vec2(0.001), vec2(0.999));
    float lineMask = texture(uLinesTex, lineUv).r;
    float glint = uStrength * exp(-1.4 * pow(x / 2.0, 2.0)) * mix(0.30, 0.14, uIsDark) * lineMask;
    float edgeGlow = 0.0;
    if (dLeft < 28.0) edgeGlow = max(edgeGlow, exp(-dLeft / 7.0) * alpha);
    if (dRight < 28.0) edgeGlow = max(edgeGlow, exp(-dRight / 7.0) * alpha);
    if (dBottom < 28.0) edgeGlow = max(edgeGlow, exp(-dBottom / 7.0) * alpha);
    vec3 col = mix(ring, vec3(1.0), clamp(glint * 0.8 + edgeGlow * 0.45, 0.0, 0.6));
    float a = clamp(alpha * mix(0.28, 0.44, uIsDark) + glint + edgeGlow * 0.45, 0.0, 0.85);
    fragColor = vec4(col, a);
    return;
  }

  // Section 4: Whole-halo lens bend, faded over 56px at viewport edges
  float z = x * 0.75;
  float dEdgeAll = min(min(dLeft, dRight), min(dTop, dBottom));
  float edgeHold = clamp(dEdgeAll / 56.0, 0.0, 1.0);
  float pushMag = 7.0 * 2.33 * z * exp(-z * z) * uStrength * edgeHold;
  vec2 push = dir * pushMag;

  // Section 4: Edge glass bevel refraction at sides and bottom
  vec2 bevelOffset = vec2(0.0);
  float edgeLineGlow = 0.0;
  if (dLeft < 60.0) {
    float k = 1.0 - dLeft / 60.0;
    bevelOffset.x += 22.0 * k * k * alpha;
    edgeLineGlow = max(edgeLineGlow, exp(-dLeft / 7.0) * alpha);
  }
  if (dRight < 60.0) {
    float k = 1.0 - dRight / 60.0;
    bevelOffset.x -= 22.0 * k * k * alpha;
    edgeLineGlow = max(edgeLineGlow, exp(-dRight / 7.0) * alpha);
  }
  if (dBottom < 60.0) {
    float k = 1.0 - dBottom / 60.0;
    bevelOffset.y -= 22.0 * k * k * alpha;
    edgeLineGlow = max(edgeLineGlow, exp(-dBottom / 7.0) * alpha);
  }

  // Wavefront progressive blur: modal mode transitions to blurred backdrop behind wave;
  // sweep-only mode keeps the page crisp at rest so finishing at t=1 never snaps.
  float blurMix = uSweepOnly > 0.5 ? 0.0 : smoothstep(uRadius + 55.0, uRadius - 95.0, dist);

  // Section 4: Trace color split (R 1.08x, G 1.00x, B 0.92x)
  vec2 basePos = pos + bevelOffset;
  float r = samplePage(basePos - push * 1.08, blurMix).r;
  float g = samplePage(basePos - push * 1.00, blurMix).g;
  float b = samplePage(basePos - push * 0.92, blurMix).b;
  vec3 page = vec3(r, g, b);

  // Section 3: Light tint vs Dark screen (smoothly cross-faded via uIsDark)
  vec3 lightCol = mix(page, ring, alpha * 0.24) + ring * alpha * 0.24 * 0.2;
  vec3 darkCol = 1.0 - (1.0 - page) * (1.0 - ring * alpha * 0.3 * 1.5);
  vec3 color = mix(lightCol, darkCol, uIsDark);

  // Section 4: Line glints sampled at bent position
  vec2 lineUv = clamp((basePos - push) / uSize, vec2(0.001), vec2(0.999));
  float lineMask = texture(uLinesTex, lineUv).r;
  float glintStrength = uStrength * exp(-1.4 * pow(x / 2.0, 2.0)) * mix(0.30, 0.14, uIsDark);
  vec3 glintColor = mix(ring, vec3(1.0), 0.20);
  color = mix(color, glintColor, clamp(lineMask * glintStrength * 1.35, 0.0, 0.75));

  // Edge glass bevel thin light line
  vec3 edgeLightColor = mix(ring, vec3(1.0), 0.45);
  color = mix(color, edgeLightColor, clamp(edgeLineGlow * 0.55, 0.0, 0.65));

  fragColor = vec4(color, 1.0);
}
`;
