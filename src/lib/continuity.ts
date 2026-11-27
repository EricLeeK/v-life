import { useCallback, useLayoutEffect, useRef, type Ref, type RefObject } from "react";
import { cssCurve, curve } from "@/lib/motion-tokens";

export interface ContinuityRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type InputModality = "pointer" | "keyboard";
export type ContinuityKind = "fullscreen" | "panel" | "menu" | "indicator" | "inScreen";

export interface OriginSnapshot {
  rect: ContinuityRect;
  borderRadius: number;
  modality: InputModality;
  timestamp: number;
  /** Opaque fill of the source control, handed to the surface so the first frame matches it. */
  background: string | null;
  resolveLiveRect: () => ContinuityRect | null;
  resolveBorderRadius: () => number;
  resolveElement: () => HTMLElement | null;
}

type OriginLike =
  | OriginSnapshot
  | { rect: ContinuityRect; borderRadius?: number; modality?: InputModality; background?: string | null };

interface SharedCapture {
  rect: ContinuityRect;
  borderRadius: number;
  timestamp: number;
  modality: InputModality;
}

interface ActiveGhost {
  node: HTMLElement;
  animations: Animation[];
}

interface OpenFlight {
  animations: Animation[];
  restore: () => void;
  /** Present while the surface is travelling, so elements inside it can move in viewport terms. */
  path?: { frames: BoxFrame[]; target: ContinuityRect; duration: number; contentNodes: HTMLElement[] };
}

interface TravelCapture {
  rect: ContinuityRect;
  timestamp: number;
}

interface ContinuityGlobalState {
  installed: boolean;
  modality: InputModality;
  lastOrigin: OriginSnapshot | null;
  shared: Map<string, SharedCapture>;
  ghosts: Map<string, ActiveGhost>;
  openFlights: WeakMap<HTMLElement, OpenFlight>;
  travel: Map<string, TravelCapture>;
  stepBack: { cleanup: (() => void) | null; tokens: Set<symbol>; manual: boolean };
}

const STATE_KEY = Symbol.for("vlife.continuityState.v2");

function getState(): ContinuityGlobalState {
  const g = globalThis as typeof globalThis & { [STATE_KEY]?: ContinuityGlobalState };
  if (!g[STATE_KEY]) {
    g[STATE_KEY] = {
      installed: false,
      modality: "pointer",
      lastOrigin: null,
      shared: new Map(),
      ghosts: new Map(),
      openFlights: new WeakMap(),
      travel: new Map(),
      stepBack: { cleanup: null, tokens: new Set(), manual: false },
    };
  }
  return g[STATE_KEY]!;
}

export function hasWebAnimations(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof Element !== "undefined" &&
    typeof Element.prototype.animate === "function"
  );
}

export function prefersReducedMotionNow(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** True only in interactive browsers when full spatial movement is allowed. */
export function continuousMotionAllowed(): boolean {
  return hasWebAnimations() && !prefersReducedMotionNow();
}

/** True in interactive browsers when reduced motion asks for a short cross-fade only. */
export function reducedCrossfadeAllowed(): boolean {
  return hasWebAnimations() && prefersReducedMotionNow();
}

export function isPhoneViewport(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 767px)").matches;
}

export function getLastInputModality(): InputModality {
  return getState().modality;
}

/** Timing in milliseconds, scaled for phone vs desktop and shortened for keyboard triggers. */
export function continuityDurationMs(kind: ContinuityKind, modality?: InputModality): number {
  if (prefersReducedMotionNow()) return 150;
  const phone = isPhoneViewport();
  const mode = modality ?? getState().modality;
  const base = phone
    ? { fullscreen: 460, panel: 400, menu: 300, indicator: 300, inScreen: 300 }[kind]
    : { fullscreen: 400, panel: 265, menu: 225, indicator: 270, inScreen: 220 }[kind];
  return !phone && mode === "keyboard" ? Math.round(base * 0.78) : base;
}

export function rectOf(element: Element | null | undefined): ContinuityRect | null {
  if (!element || !element.isConnected) return null;
  const r = element.getBoundingClientRect();
  if (!Number.isFinite(r.width) || !Number.isFinite(r.height) || r.width <= 0.5 || r.height <= 0.5) {
    return null;
  }
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

export function borderRadiusOf(element: Element | null | undefined, rect?: ContinuityRect | null): number {
  if (!element || typeof window === "undefined") return 8;
  const raw = window.getComputedStyle(element).borderTopLeftRadius || "0px";
  if (raw.endsWith("%")) {
    const pct = parseFloat(raw) / 100;
    const box = rect ?? rectOf(element);
    return box ? Math.min(box.width, box.height) * (Number.isFinite(pct) ? pct : 0.5) : 22;
  }
  const px = parseFloat(raw);
  if (!Number.isFinite(px)) return 8;
  const box = rect ?? rectOf(element);
  return box ? Math.min(px, Math.min(box.width, box.height) / 2) : px;
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

/** Evaluates a CSS cubic-bezier timing function so a move can be sampled into exact keyframes. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (u: number) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number) => ((ay * u + by) * u + cy) * u;
  const slopeX = (u: number) => (3 * ax * u + 2 * bx) * u + cx;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 8; i += 1) {
      const error = sampleX(u) - t;
      if (Math.abs(error) < 1e-5) return sampleY(u);
      const slope = slopeX(u);
      if (Math.abs(slope) < 1e-6) break;
      u -= error / slope;
    }
    let lo = 0;
    let hi = 1;
    u = t;
    for (let i = 0; i < 24; i += 1) {
      const x = sampleX(u);
      if (Math.abs(x - t) < 1e-5) break;
      if (t > x) lo = u;
      else hi = u;
      u = (lo + hi) / 2;
    }
    return sampleY(u);
  };
}

interface Curve {
  at: (t: number) => number;
  css: string;
}
/** A surface growing out of its control is an entrance; shrinking back into it is an exit. */
const OPEN: Curve = { at: cubicBezier(...curve.out), css: cssCurve.out };
const CLOSE: Curve = { at: cubicBezier(...curve.in), css: cssCurve.in };
const easeInOut = cubicBezier(...curve.inOut);
/** Enough samples that a piecewise-linear track is indistinguishable from the curve at 60–120 fps. */
const MORPH_STEPS = 36;
/** Keep the trigger's fill near its footprint so it doesn't colour the growing surface. */
const SURFACE_FILL_HANDOFF = 0.12;

interface BoxFrame {
  offset: number;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  transform: string;
  borderRadius: string;
}

/**
 * Samples a box travelling from `from` to `to` for an element whose layout box is `layout`.
 * The easing is baked into the frames (played back linearly) so the corner radius can be
 * divided by the scale at every step: corners stay round and change smoothly instead of
 * ballooning halfway, which a two-keyframe scale + radius tween cannot avoid.
 */
function bakeBoxFrames(
  layout: ContinuityRect,
  from: ContinuityRect,
  to: ContinuityRect,
  fromRadius: number,
  toRadius: number,
  ease: Curve,
  steps = MORPH_STEPS,
): BoxFrame[] {
  const frames: BoxFrame[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const offset = i / steps;
    const progress = ease.at(offset);
    const width = lerp(from.width, to.width, progress);
    const height = lerp(from.height, to.height, progress);
    const sx = clamp(width / layout.width, 0.02, 8);
    const sy = clamp(height / layout.height, 0.02, 8);
    const dx = lerp(from.left, to.left, progress) - layout.left;
    const dy = lerp(from.top, to.top, progress) - layout.top;
    const radius = Math.max(0, lerp(fromRadius, toRadius, progress));
    frames.push({
      offset,
      dx,
      dy,
      sx,
      sy,
      transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
      borderRadius: `${(radius / sx).toFixed(2)}px / ${(radius / sy).toFixed(2)}px`,
    });
  }
  return frames;
}

/**
 * The box itself only needs its two ends: translate and scale interpolate linearly in the eased
 * progress, which is exactly the sampled path, so the browser plays the real curve on the
 * compositor. Corners (which cannot be composited) get their own animation, so a busy main
 * thread can never hold the movement back.
 */
function playBox(element: HTMLElement, frames: BoxFrame[], duration: number, easing: string, fill?: FillMode): Animation[] {
  const first = frames[0];
  const last = frames[frames.length - 1];
  return [
    element.animate([{ transform: first.transform }, { transform: last.transform }], {
      duration,
      easing,
      fill,
    }),
    element.animate(
      frames.map((frame) => ({ offset: frame.offset, borderRadius: frame.borderRadius })),
      { duration, easing: "linear", fill },
    ),
  ];
}

/** Inverse of the surface scale, so content keeps its real size and is revealed by the frame instead of stretched. */
function counterScale(frame: BoxFrame): string {
  return `scale(${(1 / frame.sx).toFixed(4)}, ${(1 / frame.sy).toFixed(4)})`;
}

function smoothRamp(value: number, start: number, end: number): number {
  return clamp((value - start) / (end - start), 0, 1);
}

/** A fill colour solid enough to hand over to an opaque surface, with its alpha removed. */
function solidColorOf(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)/);
  if (!match) return null;
  const alphaRaw = match[4];
  const alpha = alphaRaw === undefined ? 1 : alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
  if (!(alpha >= 0.5)) return null;
  return `rgb(${Math.round(+match[1])}, ${Math.round(+match[2])}, ${Math.round(+match[3])})`;
}

export function snapshotOriginFromElement(
  element: HTMLElement | null | undefined,
  modality?: InputModality,
): OriginSnapshot | null {
  const rect = rectOf(element);
  if (!element || !rect) return null;
  const radius = borderRadiusOf(element, rect);
  const background =
    typeof window !== "undefined" ? solidColorOf(window.getComputedStyle(element).backgroundColor) : null;
  const ref = typeof WeakRef !== "undefined" ? new WeakRef(element) : null;
  const live = () => {
    const liveEl = ref ? ref.deref() : element;
    return liveEl && liveEl.isConnected ? liveEl : null;
  };
  return {
    rect,
    borderRadius: radius,
    modality: modality ?? getState().modality,
    timestamp: nowMs(),
    background,
    resolveLiveRect: () => rectOf(live()),
    resolveBorderRadius: () => {
      const liveEl = live();
      const liveRect = rectOf(liveEl);
      return liveEl && liveRect ? borderRadiusOf(liveEl, liveRect) : radius;
    },
    resolveElement: live,
  };
}

export function recordOriginElement(element: HTMLElement | null | undefined, modality?: InputModality): OriginSnapshot | null {
  const state = getState();
  if (modality) state.modality = modality;
  const snap = snapshotOriginFromElement(element, modality);
  if (snap) state.lastOrigin = snap;
  return snap;
}

export function peekRecentOrigin(maxAgeMs = 900): OriginSnapshot | null {
  const origin = getState().lastOrigin;
  if (!origin) return null;
  if (nowMs() - origin.timestamp > maxAgeMs) return null;
  return origin;
}

export function consumeRecentOrigin(maxAgeMs = 900): OriginSnapshot | null {
  const state = getState();
  const origin = peekRecentOrigin(maxAgeMs);
  if (origin) state.lastOrigin = null;
  return origin;
}

const TRIGGER_SELECTOR =
  '[data-continuity-origin], button, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], a[href], summary';

/**
 * The element a surface should grow out of for a press on `target`.
 * - A menu item disappears with its menu, so the origin is handed back to the control that
 *   opened the menu (which is still there when the surface closes again).
 * - A control inside a `[data-continuity-origin]` row or card belongs to that item: the item
 *   itself becomes the surface.
 */
export function resolveOriginElement(target: Element | null | undefined): HTMLElement | null {
  let el = target?.closest<HTMLElement>(TRIGGER_SELECTOR) ?? null;
  if (!el) return null;
  for (let hop = 0; hop < 4; hop += 1) {
    const menu = el.closest<HTMLElement>('[role="menu"], [role="listbox"]');
    const openerId = menu?.getAttribute("aria-labelledby");
    const opener = openerId ? document.getElementById(openerId) : null;
    if (!opener || opener === el) break;
    el = opener;
  }
  return el.closest<HTMLElement>("[data-continuity-origin]") ?? el;
}

export function installContinuityOriginTracker(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const state = getState();
  if (state.installed) return;
  state.installed = true;

  document.addEventListener(
    "pointerdown",
    (event: PointerEvent) => {
      state.modality = "pointer";
      const target = event.target instanceof Element ? resolveOriginElement(event.target) : null;
      if (target) recordOriginElement(target, "pointer");
    },
    { capture: true, passive: true },
  );

  document.addEventListener(
    "keydown",
    (event: KeyboardEvent) => {
      if (event.key === "Tab" || event.key.startsWith("Arrow") || event.metaKey || event.ctrlKey || event.altKey) {
        state.modality = "keyboard";
      }
      if (event.key === "Enter" || event.key === " ") {
        state.modality = "keyboard";
        const active =
          (event.target instanceof Element ? resolveOriginElement(event.target) : null) ??
          (document.activeElement instanceof HTMLElement ? document.activeElement : null);
        if (active) recordOriginElement(active, "keyboard");
      }
    },
    { capture: true },
  );
}

function cancelOpenFlight(element: HTMLElement): void {
  const state = getState();
  const flight = state.openFlights.get(element);
  if (!flight) return;
  state.openFlights.delete(element);
  flight.animations.forEach((anim) => anim.cancel());
  flight.restore();
}

/** Prime a stationary, hidden panel at idle. Play the same opening flight on demand if its geometry still matches. */
export function prepareSurfaceOpen(panel: HTMLElement, trigger: HTMLElement, options: MorphSurfaceOpenOptions) {
  if (!continuousMotionAllowed() || getState().ghosts.has(options.surfaceKey)) return;
  const origin = snapshotOriginFromElement(trigger, "keyboard");
  const target = rectOf(panel);
  if (!origin || !target || !morphSurfaceOpen(panel, origin, { ...options, modality: "keyboard" })) return;
  const flight = getState().openFlights.get(panel)!;
  const theme = document.documentElement.className;
  const duration = flight.path!.duration;
  for (const animation of flight.animations) {
    animation.pause();
    animation.currentTime = 0;
  }
  let pending = true;
  const discard = () => {
    if (pending && getState().openFlights.get(panel) === flight) cancelOpenFlight(panel);
    pending = false;
  };
  return {
    discard,
    play(modality: InputModality) {
      const from = rectOf(trigger);
      if (!pending || getState().openFlights.get(panel) !== flight || !continuousMotionAllowed() ||
        !from || from.left !== origin.rect.left || from.top !== origin.rect.top ||
        from.width !== origin.rect.width || from.height !== origin.rect.height ||
        Math.abs(panel.offsetLeft - target.left) > 1 || Math.abs(panel.offsetTop - target.top) > 1 ||
        Math.abs(panel.offsetWidth - target.width) > 1 || Math.abs(panel.offsetHeight - target.height) > 1 ||
        theme !== document.documentElement.className) {
        discard();
        return false;
      }
      pending = false;
      const rate = duration / continuityDurationMs(options.kind ?? "panel", modality);
      for (const animation of flight.animations) {
        animation.playbackRate = rate;
        animation.play();
      }
      return true;
    },
  };
}

/** If a closing ghost with the same key is still in flight, consume its live box and remove it. */
function takeInterruptedGhostRect(surfaceKey?: string): { rect: ContinuityRect; borderRadius: number } | null {
  if (!surfaceKey) return null;
  const state = getState();
  const ghost = state.ghosts.get(surfaceKey);
  if (!ghost) return null;
  const liveRect = rectOf(ghost.node);
  const liveRadius = liveRect ? Math.min(liveRect.width, liveRect.height) * 0.12 : 8;
  ghost.animations.forEach((anim) => anim.cancel());
  ghost.node.remove();
  state.ghosts.delete(surfaceKey);
  return liveRect ? { rect: liveRect, borderRadius: liveRadius } : null;
}

/** Inline styles written for a flight, put back exactly when it lands or is interrupted. */
function styleScope() {
  const undo: Array<() => void> = [];
  return {
    set(node: HTMLElement, property: string, value: string) {
      const previous = node.style.getPropertyValue(property);
      const priority = node.style.getPropertyPriority(property);
      node.style.setProperty(property, value);
      undo.push(() => {
        if (previous) node.style.setProperty(property, previous, priority);
        else node.style.removeProperty(property);
      });
    },
    add(fn: () => void) {
      undo.push(fn);
    },
    restore() {
      while (undo.length) undo.pop()!();
    },
  };
}

const MAX_SOURCE_GHOST_NODES = 60;
const TITLE_SELECTOR = "[data-continuity-title]";

/** The box the visible text of a title occupies: the element itself, or the text area inside a field. */
function titleTextRect(el: HTMLElement): ContinuityRect | null {
  const rect = rectOf(el);
  if (!rect) return null;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return rect;
  const cs = window.getComputedStyle(el);
  const fontSize = parseFloat(cs.fontSize) || 14;
  const lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.25;
  const left = rect.left + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.paddingLeft) || 0);
  const right = rect.left + rect.width - (parseFloat(cs.borderRightWidth) || 0) - (parseFloat(cs.paddingRight) || 0);
  return { left, top: rect.top + (rect.height - lineHeight) / 2, width: Math.max(1, right - left), height: lineHeight };
}

/**
 * The same line of text before and after (a row's title and the field that edits it) is one
 * element, not two: a copy of it travels from one box to the other at a uniform scale, above
 * both surfaces, while the real copies stay invisible. Transform only, on the compositor.
 */
interface TitleFlight {
  from: HTMLElement;
  to: HTMLElement;
  fromBox: ContinuityRect;
  toBox: ContinuityRect;
}

/** Measured before anything moves: both boxes are resting layout. */
function measureTitleFlight(from: HTMLElement | null | undefined, to: HTMLElement | null | undefined): TitleFlight | null {
  if (!from || !to) return null;
  const fromBox = titleTextRect(from);
  const toBox = titleTextRect(to);
  return fromBox && toBox ? { from, to, fromBox, toBox } : null;
}

function flyTitle(
  { from, to, fromBox, toBox }: TitleFlight,
  text: string,
  duration: number,
  hide: HTMLElement[],
  easing: string,
): { animation: Animation; cleanup: () => void } | null {
  if (!text.trim()) return null;
  const fromStyle = window.getComputedStyle(from);
  const toStyle = window.getComputedStyle(to);
  const fromFont = parseFloat(fromStyle.fontSize) || 14;
  const scale = clamp((parseFloat(toStyle.fontSize) || fromFont) / fromFont, 0.25, 4);

  const flyer = document.createElement("div");
  flyer.setAttribute("aria-hidden", "true");
  flyer.className = "continuity-source-ghost";
  flyer.textContent = text;
  const lineHeight = fromBox.height;
  Object.assign(flyer.style, {
    position: "fixed",
    left: `${fromBox.left}px`,
    top: `${fromBox.top}px`,
    width: `${Math.max(fromBox.width, toBox.width / scale)}px`,
    height: `${lineHeight}px`,
    margin: "0",
    padding: "0",
    font: fromStyle.font,
    letterSpacing: fromStyle.letterSpacing,
    lineHeight: `${lineHeight}px`,
    color: fromStyle.color,
    textDecoration: fromStyle.textDecorationLine === "none" ? "none" : fromStyle.textDecoration,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    pointerEvents: "none",
    transformOrigin: "0 0",
    zIndex: "2147483000",
    willChange: "transform",
  });
  document.body.appendChild(flyer);

  const restores = hide.map((el) => {
    const previous = el.style.getPropertyValue("visibility");
    const fill = el.style.getPropertyValue("-webkit-text-fill-color");
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.style.setProperty("-webkit-text-fill-color", "transparent");
      return () => {
        if (fill) el.style.setProperty("-webkit-text-fill-color", fill);
        else el.style.removeProperty("-webkit-text-fill-color");
      };
    }
    el.style.setProperty("visibility", "hidden");
    return () => {
      if (previous) el.style.setProperty("visibility", previous);
      else el.style.removeProperty("visibility");
    };
  });

  // Text sits on its line centred, so the landing box is aligned by its vertical middle.
  const dx = toBox.left - fromBox.left;
  const dy = toBox.top + toBox.height / 2 - (fromBox.top + (lineHeight * scale) / 2);
  const animation = flyer.animate(
    [
      { transform: "translate3d(0, 0, 0) scale(1)" },
      { transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})` },
    ],
    { duration, easing, fill: "forwards" },
  );
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    flyer.remove();
    restores.forEach((restore) => restore());
  };
  animation.finished.catch(() => undefined).finally(cleanup);
  return { animation, cleanup };
}

/** A weightless copy of the pressed control's content, laid over the surface's first frame so it can fade out. */
function buildSourceGhost(source: HTMLElement, rect: ContinuityRect): HTMLElement | null {
  if (source.getElementsByTagName("*").length > MAX_SOURCE_GHOST_NODES) return null;
  const ghost = stripForFlight(source.cloneNode(true) as HTMLElement);
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.classList.add("continuity-source-ghost");
  Object.assign(ghost.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: "0",
    opacity: "1",
    transform: "none",
    transformOrigin: "0 0",
    background: "transparent",
    borderColor: "transparent",
    boxShadow: "none",
    pointerEvents: "none",
    zIndex: "2147483000",
  });
  return ghost;
}

export interface MorphSurfaceOpenOptions {
  surfaceKey?: string;
  kind?: ContinuityKind;
  modality?: InputModality;
  targetBorderRadius?: number;
  contentSelector?: string;
  /** Treat direct element children as content when no explicit `[data-continuity-content]` wrapper is present. */
  fadeDirectChildren?: boolean;
  /**
   * `fade` (default): content that only the open state has fades in once the surface is mostly open.
   * `reveal`: content stays visible at its real size and is uncovered by the growing frame — for a
   * surface whose first row is the control it grew from (a search field into its palette).
   */
  content?: "fade" | "reveal";
}

/**
 * Animates a real mounted surface (dialog, AI panel, command palette, zen workspace) from its
 * source control's box into its resting box using transforms only. The surface is opaque the
 * whole way, starts in the source's own colour and corner radius, and its content is never
 * stretched: it keeps its real size inside the growing frame.
 * Returns true when a spatial morph was started.
 */
export function morphSurfaceOpen(
  element: HTMLElement | null | undefined,
  origin: OriginLike | null | undefined,
  options: MorphSurfaceOpenOptions = {},
): boolean {
  if (!element) return false;
  cancelOpenFlight(element);

  const interrupted = takeInterruptedGhostRect(options.surfaceKey);

  if (reducedCrossfadeAllowed()) {
    const anim = element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: cssCurve.out });
    const flight: OpenFlight = { animations: [anim], restore: () => undefined };
    getState().openFlights.set(element, flight);
    anim.finished.catch(() => undefined).finally(() => {
      if (getState().openFlights.get(element) === flight) getState().openFlights.delete(element);
    });
    return false;
  }

  if (!continuousMotionAllowed()) return false;

  const target = rectOf(element);
  const fromRect = interrupted?.rect ?? origin?.rect ?? null;
  if (!target || !fromRect) return false;

  const fromRadius = interrupted?.borderRadius ?? origin?.borderRadius ?? 8;
  const toRadius = options.targetBorderRadius ?? borderRadiusOf(element, target);
  const duration = continuityDurationMs(options.kind ?? "panel", options.modality ?? origin?.modality);

  if (
    Math.abs(fromRect.left - target.left) < 1 &&
    Math.abs(fromRect.top - target.top) < 1 &&
    Math.abs(fromRect.width / target.width - 1) < 0.015 &&
    Math.abs(fromRect.height / target.height - 1) < 0.015
  ) {
    return false;
  }

  // Read everything first, then write: one layout pass for the whole flight.
  const frames = bakeBoxFrames(target, fromRect, target, fromRadius, toRadius, OPEN);
  const computed = window.getComputedStyle(element);
  const clipsAlready = ![computed.overflowX || "visible", computed.overflowY || "visible"].every((v) => v === "visible");
  const surfaceFill = solidColorOf(computed.backgroundColor);
  const originFill = interrupted ? null : (origin && "background" in origin ? origin.background ?? null : null);
  const changesFill = originFill && surfaceFill && originFill !== surfaceFill;
  const positioned = computed.position && computed.position !== "static";
  const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
  const borderTop = parseFloat(computed.borderTopWidth) || 0;

  const selector = options.contentSelector ?? "[data-continuity-content]";
  let contentNodes = Array.from(element.querySelectorAll<HTMLElement>(selector));
  if (contentNodes.length === 0 && options.fadeDirectChildren) {
    contentNodes = Array.from(element.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  }
  // Nested content would be counter-scaled twice; the outermost wrapper carries its descendants.
  contentNodes = contentNodes.filter((node) => !contentNodes.some((other) => other !== node && other.contains(node)));
  const contentRects = contentNodes.map((node) => node.getBoundingClientRect());

  const sourceEl = !interrupted && origin && "resolveElement" in origin ? origin.resolveElement() : null;
  const sourceGhost = sourceEl && positioned ? buildSourceGhost(sourceEl, fromRect) : null;
  const sourceTitle = sourceEl?.querySelector<HTMLElement>(TITLE_SELECTOR) ?? null;
  const titlePath = sourceTitle ? measureTitleFlight(sourceTitle, element.querySelector<HTMLElement>(TITLE_SELECTOR)) : null;

  const styles = styleScope();
  styles.set(element, "transform-origin", "0 0");
  styles.set(element, "will-change", "transform");
  if (!clipsAlready) styles.set(element, "overflow", "clip");
  // An unstyled positioning wrapper clips the panel it holds while it grows; it carries that
  // panel's shadow for the flight so the shadow travels with the frame instead of popping in.
  const skin = surfaceFill ? computed : skinOf(element);
  if (skin !== computed && skin.boxShadow && skin.boxShadow !== "none") {
    styles.set(element, "box-shadow", skin.boxShadow);
  }

  const animations: Animation[] = playBox(element, frames, duration, OPEN.css);

  if (changesFill) {
    animations.push(
      element.animate(
        [
          { backgroundColor: originFill, offset: 0, easing: OPEN.css },
          { backgroundColor: surfaceFill, offset: SURFACE_FILL_HANDOFF },
          { backgroundColor: surfaceFill, offset: 1 },
        ],
        { duration, easing: "linear" },
      ),
    );
  }

  const fades = options.content !== "reveal";
  contentNodes.forEach((node, index) => {
    const box = contentRects[index];
    if (!fades) {
      // Revealed content is uncovered by the frame; an entrance fade of its own would leave the frame empty.
      node.setAttribute("data-continuity-reveal", "");
      styles.add(() => node.removeAttribute("data-continuity-reveal"));
    }
    styles.set(node, "transform-origin", `${(target.left - box.left).toFixed(2)}px ${(target.top - box.top).toFixed(2)}px`);
    animations.push(
      node.animate(
        frames.map((frame) => ({
          offset: frame.offset,
          transform: counterScale(frame),
          ...(fades ? { opacity: smoothRamp(frame.offset, 0.3, 0.8) } : null),
        })),
        { duration, easing: "linear" },
      ),
    );
  });

  const title = titlePath ? flyTitle(titlePath, titlePath.from.textContent ?? "", duration, [titlePath.to], OPEN.css) : null;
  if (title) {
    animations.push(title.animation);
    styles.add(title.cleanup);
  }

  if (sourceGhost) {
    sourceGhost.style.left = `${-borderLeft}px`;
    sourceGhost.style.top = `${-borderTop}px`;
    // The title travels on its own; the rest of the source leaves in the first fifth of the move.
    if (title) sourceGhost.querySelector<HTMLElement>(TITLE_SELECTOR)?.style.setProperty("visibility", "hidden");
    element.appendChild(sourceGhost);
    styles.add(() => sourceGhost.remove());
    const fadeEnd = changesFill ? SURFACE_FILL_HANDOFF : title ? 0.2 : 0.3;
    animations.push(
      sourceGhost.animate(
        frames.map((frame) => ({
          offset: frame.offset,
          transform: counterScale(frame),
          opacity: 1 - smoothRamp(frame.offset, 0, fadeEnd),
        })),
        { duration, easing: "linear", fill: "forwards" },
      ),
    );
  }

  const flight: OpenFlight = {
    animations,
    restore: styles.restore,
    path: { frames, target, duration, contentNodes },
  };
  getState().openFlights.set(element, flight);
  Promise.all(animations.map((a) => a.finished.catch(() => undefined))).finally(() => {
    if (getState().openFlights.get(element) !== flight) return;
    getState().openFlights.delete(element);
    styles.restore();
  });
  return true;
}

/** Plain entrance for a surface nothing on screen opened (a shortcut, a deep link): it still arrives, it does not cut. */
export function enterSurface(element: HTMLElement | null | undefined, kind: ContinuityKind = "panel"): void {
  if (!element || !hasWebAnimations()) return;
  if (prefersReducedMotionNow()) {
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: cssCurve.out });
    return;
  }
  element.animate(
    [
      { opacity: 0, transform: "translate3d(0, 10px, 0) scale(0.96)" },
      { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
    ],
    { duration: continuityDurationMs(kind), easing: cssCurve.out },
  );
}

function stripForFlight(clone: HTMLElement): HTMLElement {
  clone.removeAttribute("id");
  clone.removeAttribute("role");
  clone.removeAttribute("aria-modal");
  clone.removeAttribute("aria-label");
  clone.removeAttribute("aria-labelledby");
  clone.removeAttribute("aria-describedby");
  clone.removeAttribute("data-continuity-origin");
  clone.querySelectorAll("[id],[role],[aria-label],[autofocus]").forEach((el) => {
    el.removeAttribute("id");
    el.removeAttribute("role");
    el.removeAttribute("aria-label");
    el.removeAttribute("autofocus");
  });
  return clone;
}

const MAX_FLIGHT_CLONE_NODES = 2500;
const SCROLLER_SELECTOR = '.overflow-y-auto, .overflow-auto, [data-radix-scroll-area-viewport], [class*="_body_"]';

/** A visual copy of `source` for the closing flight, with the state a plain clone drops (select values, scroll offsets). */
function cloneForFlight(source: HTMLElement): HTMLElement | null {
  if (source.getElementsByTagName("*").length > MAX_FLIGHT_CLONE_NODES) return null;
  const clone = stripForFlight(source.cloneNode(true) as HTMLElement);
  clone.querySelector(".continuity-source-ghost")?.remove();

  const selects = source.querySelectorAll("select");
  if (selects.length) {
    const copies = clone.querySelectorAll("select");
    selects.forEach((select, index) => {
      if (copies[index]) copies[index].selectedIndex = select.selectedIndex;
    });
  }
  return clone;
}

function syncScrollOffsets(source: HTMLElement, clone: HTMLElement): void {
  if (source.scrollTop) clone.scrollTop = source.scrollTop;
  const scrollers = source.querySelectorAll<HTMLElement>(SCROLLER_SELECTOR);
  if (!scrollers.length) return;
  const copies = clone.querySelectorAll<HTMLElement>(SCROLLER_SELECTOR);
  scrollers.forEach((scroller, index) => {
    if (scroller.scrollTop && copies[index]) copies[index].scrollTop = scroller.scrollTop;
  });
}

interface FlightShell {
  host: HTMLElement;
  clone: HTMLElement | null;
  fill: string | null;
  /** Scale the surface already had when it was let go (mid-drag), carried by the copy. */
  kx: number;
  ky: number;
}

/** The element that paints a surface: itself, or the panel inside an unstyled positioning wrapper. */
function skinOf(element: HTMLElement): CSSStyleDeclaration {
  const own = window.getComputedStyle(element);
  if (solidColorOf(own.backgroundColor)) return own;
  for (const child of Array.from(element.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const style = window.getComputedStyle(child);
    if (solidColorOf(style.backgroundColor)) return style;
  }
  return own;
}

/** An inert, opaque stand-in for a surface that React has already unmounted. */
function spawnFlightShell(
  element: HTMLElement,
  startRect: ContinuityRect,
  radius: number,
  zIndex?: number,
  contentAtRealSize = false,
): FlightShell {
  const computed = window.getComputedStyle(element);
  const skin = skinOf(element);
  const wrapped = skin !== computed;
  const layoutWidth = element.offsetWidth || startRect.width;
  const layoutHeight = element.offsetHeight || startRect.height;
  // Let go mid-drag, the surface is scaled as a whole; caught mid-open, its content was already at real size.
  const kx = contentAtRealSize ? 1 : clamp(startRect.width / layoutWidth, 0.05, 20);
  const ky = contentAtRealSize ? 1 : clamp(startRect.height / layoutHeight, 0.05, 20);
  const clone = cloneForFlight(element);

  const host = document.createElement("div");
  host.className = "continuity-flight-shell";
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  if (element.closest(".dark") || document.documentElement.classList.contains("dark")) host.classList.add("dark");
  if (element.closest(".arc-runtime") || element.classList.contains("arc-runtime")) host.classList.add("arc-runtime");

  Object.assign(host.style, {
    position: "fixed",
    left: `${startRect.left}px`,
    top: `${startRect.top}px`,
    width: `${startRect.width}px`,
    height: `${startRect.height}px`,
    boxSizing: "border-box",
    zIndex: String(zIndex ?? (Number.parseInt(computed.zIndex, 10) || 60)),
    transformOrigin: "0 0",
    pointerEvents: "none",
    overflow: "hidden",
    backgroundColor: skin.backgroundColor,
    border: skin.border,
    boxShadow: skin.boxShadow,
    borderRadius: `${radius}px`,
    willChange: "transform, opacity",
  });

  if (clone) {
    // The host draws the border and fill; the copy sits exactly where the real content was.
    const borderLeft = parseFloat(skin.borderLeftWidth) || 0;
    const borderTop = parseFloat(skin.borderTopWidth) || 0;
    Object.assign(clone.style, {
      position: "absolute",
      left: `${-borderLeft}px`,
      top: `${-borderTop}px`,
      right: "auto",
      bottom: "auto",
      margin: "0",
      width: `${layoutWidth}px`,
      height: `${layoutHeight}px`,
      maxWidth: "none",
      maxHeight: "none",
      transform: `scale(${kx.toFixed(4)}, ${ky.toFixed(4)})`,
      transformOrigin: "0 0",
      boxShadow: "none",
      pointerEvents: "none",
    });
    if (!wrapped) clone.style.border = computed.border;
    host.appendChild(clone);
  }
  document.body.appendChild(host);
  if (clone) syncScrollOffsets(element, clone);
  return { host, clone, fill: solidColorOf(skin.backgroundColor), kx, ky };
}

function flyShell(shell: FlightShell, animations: Animation[], surfaceKey?: string): void {
  const state = getState();
  const entry: ActiveGhost = { node: shell.host, animations };
  if (surfaceKey) state.ghosts.set(surfaceKey, entry);
  Promise.all(animations.map((a) => a.finished.catch(() => undefined))).finally(() => {
    shell.host.remove();
    animations.forEach((a) => a.cancel());
    if (surfaceKey && state.ghosts.get(surfaceKey) === entry) state.ghosts.delete(surfaceKey);
  });
}

export interface MorphSurfaceCloseOptions {
  surfaceKey?: string;
  kind?: ContinuityKind;
  modality?: InputModality;
  fromBorderRadius?: number;
  targetBorderRadius?: number;
  /** Fill of the control the surface lands on; the shell takes it on as it arrives. */
  targetBackground?: string | null;
  /** The control the surface lands on; a shared title inside it receives the surface's title. */
  targetElement?: HTMLElement | null;
  zIndex?: number;
}

/**
 * Spawns an inert, opaque visual shell from `element`'s current live box and shrinks it back
 * into `targetRect`, keeping React's real unmount and focus restoration immediate. Without a
 * live target (the source is gone, or nothing on screen opened the surface) the shell simply
 * recedes and fades, so a close is never a hard cut.
 */
export function morphSurfaceClose(
  element: HTMLElement | null | undefined,
  resolveTarget: (() => ContinuityRect | null) | ContinuityRect | null | undefined,
  options: MorphSurfaceCloseOptions = {},
): void {
  if (!element || !hasWebAnimations()) return;

  const startRect = rectOf(element);
  const caughtMidOpen = !!getState().openFlights.get(element)?.path;
  cancelOpenFlight(element);
  if (!startRect) return;

  const state = getState();
  if (options.surfaceKey) {
    const existing = state.ghosts.get(options.surfaceKey);
    if (existing) {
      existing.animations.forEach((a) => a.cancel());
      existing.node.remove();
      state.ghosts.delete(options.surfaceKey);
    }
  }

  const fromRadius = options.fromBorderRadius ?? borderRadiusOf(element, startRect);

  if (prefersReducedMotionNow()) {
    const shell = spawnFlightShell(element, startRect, fromRadius, options.zIndex, caughtMidOpen);
    flyShell(shell, [shell.host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: cssCurve.in, fill: "forwards" })]);
    return;
  }

  const toRect = typeof resolveTarget === "function" ? resolveTarget() : resolveTarget;
  const titlePath = toRect
    ? measureTitleFlight(
        element.querySelector<HTMLElement>(TITLE_SELECTOR),
        options.targetElement?.querySelector<HTMLElement>(TITLE_SELECTOR),
      )
    : null;
  const shell = spawnFlightShell(element, startRect, fromRadius, options.zIndex, caughtMidOpen);

  if (!toRect) {
    const lift = Math.min(10, startRect.height * 0.03);
    flyShell(
      shell,
      [
        shell.host.animate(
          [
            { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
            { opacity: 0, transform: `translate3d(${(startRect.width * 0.015).toFixed(2)}px, ${(startRect.height * 0.015 + lift).toFixed(2)}px, 0) scale(0.97)` },
          ],
          { duration: Math.round(continuityDurationMs("menu", options.modality) * 0.7), easing: cssCurve.in, fill: "forwards" },
        ),
      ],
      options.surfaceKey,
    );
    return;
  }

  const toRadius = options.targetBorderRadius ?? 10;
  const duration = Math.round(continuityDurationMs(options.kind ?? "panel", options.modality) * 0.88);
  const frames = bakeBoxFrames(startRect, startRect, toRect, fromRadius, toRadius, CLOSE);
  const animations: Animation[] = [];

  animations.push(...playBox(shell.host, frames, duration, CLOSE.css, "forwards"));
  animations.push(
    shell.host.animate(
      [
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.74 },
        { opacity: 0, offset: 1 },
      ],
      { duration, easing: "linear", fill: "forwards" },
    ),
  );

  const targetFill = solidColorOf(options.targetBackground);
  if (targetFill && shell.fill && targetFill !== shell.fill) {
    animations.push(
      shell.host.animate(
        [
          { backgroundColor: shell.fill, offset: 0 },
          { backgroundColor: shell.fill, offset: 1 - SURFACE_FILL_HANDOFF, easing: CLOSE.css },
          { backgroundColor: targetFill, offset: 1 },
        ],
        { duration, easing: "linear", fill: "forwards" },
      ),
    );
  }

  if (shell.clone) {
    animations.push(
      shell.clone.animate(
        frames.map((frame) => ({
          offset: frame.offset,
          transform: `scale(${(shell.kx / frame.sx).toFixed(4)}, ${(shell.ky / frame.sy).toFixed(4)})`,
          opacity: 1 - smoothRamp(frame.offset, 0, 0.3),
        })),
        { duration, easing: "linear", fill: "forwards" },
      ),
    );
  }

  if (titlePath) {
    const field = titlePath.from;
    const text =
      field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.value : field.textContent ?? "";
    const shellTitle = shell.clone?.querySelector<HTMLElement>(TITLE_SELECTOR);
    const title = flyTitle(titlePath, text, duration, shellTitle ? [shellTitle, titlePath.to] : [titlePath.to], CLOSE.css);
    if (title) animations.push(title.animation);
  }

  flyShell(shell, animations, options.surfaceKey);
}

/**
 * Fades a scrim that is about to be unmounted (a plain backdrop element that React removes at
 * once), so the dim leaves with the surface instead of cutting while the surface is still moving.
 */
export function fadeOutBackdrop(element: HTMLElement | null | undefined, durationMs?: number): void {
  if (!element || !element.isConnected || !hasWebAnimations()) return;
  const computed = window.getComputedStyle(element);
  const startOpacity = computed.opacity || "1";
  const ghost = document.createElement("div");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  Object.assign(ghost.style, {
    position: "fixed",
    inset: "0",
    zIndex: computed.zIndex,
    backgroundColor: computed.backgroundColor,
    pointerEvents: "none",
  });
  document.body.appendChild(ghost);
  const duration = durationMs ?? (prefersReducedMotionNow() ? 150 : Math.round(continuityDurationMs("panel") * 0.8));
  const anim = ghost.animate([{ opacity: startOpacity }, { opacity: 0 }], { duration, easing: cssCurve.in, fill: "forwards" });
  anim.finished.catch(() => undefined).finally(() => ghost.remove());
}

function assignRef<T>(ref: Ref<T> | undefined | null, value: T | null): void {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

const hiddenOrigins = new WeakMap<HTMLElement, number>();

/**
 * Keeps the source out of sight while it "is" the open surface, so there is one element, not two.
 * Counted, so a quick re-open while the previous close is still landing cannot reveal it early.
 */
function hideOriginWhileOpen(origin: OriginSnapshot): (() => void) | null {
  const el = origin.resolveElement();
  if (!el) return null;
  hiddenOrigins.set(el, (hiddenOrigins.get(el) ?? 0) + 1);
  el.setAttribute("data-continuity-away", "");
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = (hiddenOrigins.get(el) ?? 1) - 1;
    if (remaining > 0) {
      hiddenOrigins.set(el, remaining);
      return;
    }
    hiddenOrigins.delete(el);
    el.removeAttribute("data-continuity-away");
  };
}

export interface OriginSurfaceOptions {
  kind?: ContinuityKind;
  /** Resting corner radius of the surface in px. */
  radius?: number;
  /** Hide the pressed control while the surface it became is open. Off for confirmations that must keep their context visible. */
  hideOrigin?: boolean;
  zIndex?: number;
  /** Step back AppShell while the surface is mounted. Defaults to true. */
  stepBack?: boolean;
}

/**
 * Ref for an overlay surface (dialog, sheet) that grows out of whatever was just pressed and
 * shrinks back into it when it unmounts. Falls back to a plain entrance/exit when nothing on
 * screen opened it. Pass the component's forwarded ref so callers keep their handle.
 */
export function useOriginSurface<T extends HTMLElement>(
  forwardedRef: Ref<T> | undefined | null,
  { kind = "panel", radius, hideOrigin = true, zIndex, stepBack = true }: OriginSurfaceOptions = {},
): (node: T | null) => void | (() => void) {
  const forwarded = useRef(forwardedRef);
  const nodeRef = useRef<T | null>(null);

  useLayoutEffect(() => {
    if (forwarded.current === forwardedRef) return;
    if (nodeRef.current) assignRef(forwarded.current, null);
    forwarded.current = forwardedRef;
    if (nodeRef.current) assignRef(forwardedRef, nodeRef.current);
  }, [forwardedRef]);

  return useCallback(
    (node: T | null) => {
      nodeRef.current = node;
      assignRef(forwarded.current, node);
      if (!node) return;

      const releaseStepBack = stepBack ? acquireShellStepBack() : null;
      const origin = consumeRecentOrigin(1200);
      let restoreOrigin: (() => void) | null = null;
      if (origin) {
        const morphed = morphSurfaceOpen(node, origin, {
          kind,
          targetBorderRadius: radius,
          fadeDirectChildren: true,
        });
        if (morphed && hideOrigin) restoreOrigin = hideOriginWhileOpen(origin);
      } else {
        enterSurface(node, kind);
      }

      return () => {
        releaseStepBack?.();
        const landing = node.isConnected ? origin?.resolveLiveRect() ?? null : null;
        if (node.isConnected) {
          morphSurfaceClose(node, landing, {
            kind,
            modality: origin?.modality,
            fromBorderRadius: radius,
            targetBorderRadius: origin?.resolveBorderRadius(),
            targetBackground: origin?.background,
            targetElement: origin?.resolveElement(),
            zIndex,
          });
        }
        if (restoreOrigin) {
          // The source reappears as the returning shell dissolves onto it, not while it is still far away.
          const settle =
            landing && continuousMotionAllowed()
              ? continuityDurationMs(kind, origin?.modality) * 0.88 * 0.72
              : 0;
          if (settle > 0) window.setTimeout(restoreOrigin, settle);
          else restoreOrigin();
        }
        nodeRef.current = null;
        assignRef(forwarded.current, null);
      };
    },
    [kind, radius, hideOrigin, zIndex, stepBack],
  );
}

/** Captures a shared element's bounding box before a route or view transition. */
export function captureSharedElement(
  key: string,
  element: Element | null | undefined,
  modality?: InputModality,
): void {
  if (!key || !element || !continuousMotionAllowed()) return;
  const rect = rectOf(element);
  if (!rect) return;
  getState().shared.set(key, {
    rect,
    borderRadius: borderRadiusOf(element, rect),
    timestamp: nowMs(),
    modality: modality ?? getState().modality,
  });
}

export function consumeSharedElement(key: string, maxAgeMs = 800): SharedCapture | null {
  const shared = getState().shared;
  const entry = shared.get(key);
  if (!entry) return null;
  shared.delete(key);
  if (nowMs() - entry.timestamp > maxAgeMs) return null;
  return entry;
}

type FlightPath = NonNullable<OpenFlight["path"]>;

/** The travelling surface that `element` is riding in, if any. */
function flightCarrying(element: HTMLElement): FlightPath | null {
  const flights = getState().openFlights;
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const path = flights.get(parent)?.path;
    if (path) return path;
  }
  return null;
}

/**
 * A shared element inside a surface that is itself travelling: its keyframes are solved in
 * viewport terms against the surface's own path, so it leaves exactly from its source box and
 * lands exactly on its resting box while the surface grows around it.
 */
function animateSharedInsideFlight(
  el: HTMLElement,
  source: ContinuityRect,
  measured: ContinuityRect,
  path: FlightPath,
  uniform: boolean,
): Animation {
  const { frames, target } = path;
  const first = frames[0];
  // Content wrappers are counter-scaled about the surface corner: inside one, only the surface's translation applies.
  const unscaled = path.contentNodes.some((node) => node.contains(el));
  const scaleAt = (frame: BoxFrame) => (unscaled ? { x: 1, y: 1 } : { x: frame.sx, y: frame.sy });
  const s0 = scaleAt(first);
  // `measured` was read with the surface's first frame applied; undo it to get the resting box.
  const rest: ContinuityRect = {
    left: target.left + (measured.left - target.left - first.dx) / s0.x,
    top: target.top + (measured.top - target.top - first.dy) / s0.y,
    width: measured.width / s0.x,
    height: measured.height / s0.y,
  };

  const keyframes = frames.map((frame) => {
    const progress = OPEN.at(frame.offset);
    const scale = scaleAt(frame);
    const height = lerp(source.height, rest.height, progress);
    const width = uniform ? (rest.width * height) / rest.height : lerp(source.width, rest.width, progress);
    const left = lerp(source.left, rest.left, progress);
    const top = lerp(source.top, rest.top, progress);
    const tx = target.left + (left - target.left - frame.dx) / scale.x - rest.left;
    const ty = target.top + (top - target.top - frame.dy) / scale.y - rest.top;
    const kx = clamp(width / (rest.width * scale.x), 0.02, 50);
    const ky = clamp(height / (rest.height * scale.y), 0.02, 50);
    return {
      offset: frame.offset,
      transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${kx.toFixed(4)}, ${ky.toFixed(4)})`,
    };
  });

  const previousOrigin = el.style.transformOrigin;
  el.style.transformOrigin = "0 0";
  const anim = el.animate(keyframes, { duration: path.duration, easing: "linear" });
  anim.finished.catch(() => undefined).finally(() => {
    el.style.transformOrigin = previousOrigin;
  });
  return anim;
}

/**
 * Matches a destination element (e.g. a page h1, back link, or icon badge) with a
 * previously captured source element of the same `sharedKey` and animates between them
 * using transforms only (uniform scale for text so type never distorts).
 */
export function useSharedElement(
  sharedKey: string | undefined,
  ref: RefObject<HTMLElement | null>,
  options: { kind?: ContinuityKind; uniformScale?: boolean } = {},
): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!sharedKey || !el) return;
    const source = consumeSharedElement(sharedKey);
    if (!source || !continuousMotionAllowed()) return;

    const measured = rectOf(el);
    if (!measured) return;

    const carrier = flightCarrying(el);
    if (carrier) {
      const anim = animateSharedInsideFlight(el, source.rect, measured, carrier, options.uniformScale ?? true);
      return () => anim.cancel();
    }

    const target = measured;
    const uniform = options.uniformScale ?? true;
    const rawScaleY = clamp(source.rect.height / target.height, 0.2, 3.5);
    const sx = uniform ? rawScaleY : clamp(source.rect.width / target.width, 0.2, 3.5);
    const sy = rawScaleY;
    const dx = source.rect.left - target.left;
    const dy = source.rect.top - target.top;

    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.02) return;

    const duration = continuityDurationMs(options.kind ?? "fullscreen", source.modality);
    const prevOrigin = el.style.transformOrigin;
    const prevZ = el.style.zIndex;
    const prevPos = el.style.position;
    el.style.transformOrigin = "0 0";
    if (!prevPos) el.style.position = "relative";
    el.style.zIndex = "20";

    const anim = el.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
        },
        {
          transform: "translate3d(0px, 0px, 0) scale(1, 1)",
        },
      ],
      { duration, easing: cssCurve.out },
    );

    anim.finished.catch(() => undefined).finally(() => {
      el.style.transformOrigin = prevOrigin;
      el.style.zIndex = prevZ;
      el.style.position = prevPos;
    });

    return () => anim.cancel();
  }, [sharedKey, ref, options.kind, options.uniformScale]);
}

/* ---------------------------------------------------------------------------------------------
 * Pattern (g): one indicator that travels between tabs / navigation items.
 * ------------------------------------------------------------------------------------------- */

/** Remembers where a group's indicator was when its old host let go of it. */
export function storeTravelRect(group: string, element: Element | null | undefined): void {
  if (!group || !continuousMotionAllowed()) return;
  const rect = rectOf(element);
  if (rect) getState().travel.set(group, { rect, timestamp: nowMs() });
}

/** The box the group's indicator just left, if it left within this same update. */
export function takeTravelRect(group: string, maxAgeMs = 160): ContinuityRect | null {
  const travel = getState().travel;
  const entry = travel.get(group);
  if (!entry) return null;
  travel.delete(group);
  return nowMs() - entry.timestamp <= maxAgeMs ? entry.rect : null;
}

const TRAVEL_STEPS = 36;
const TRAVEL_LAGS = [0.3, 0.24, 0.18, 0.13, 0.09, 0.06, 0.03, 0];

/**
 * Moves an indicator from `from` into its own resting box. The edge facing the destination
 * leaves first and the other follows, so the indicator stretches on the way and settles as it
 * lands; at its longest it is squashed slightly across. Transforms only, corners kept round.
 */
export function animateTravel(element: HTMLElement | null | undefined, from: ContinuityRect | null | undefined): Animation | null {
  if (!element || !from || !continuousMotionAllowed()) return null;
  const to = rectOf(element);
  if (!to) return null;

  const deltaX = from.left + from.width / 2 - (to.left + to.width / 2);
  const deltaY = from.top + from.height / 2 - (to.top + to.height / 2);
  if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1 && Math.abs(from.width - to.width) < 1 && Math.abs(from.height - to.height) < 1) {
    return null;
  }

  const horizontal = Math.abs(deltaX) >= Math.abs(deltaY);
  // Main axis: the axis of travel. `a` is the near (left/top) edge and `b` the far edge.
  const a0 = horizontal ? from.left : from.top;
  const b0 = horizontal ? from.left + from.width : from.top + from.height;
  const a1 = horizontal ? to.left : to.top;
  const b1 = horizontal ? to.left + to.width : to.top + to.height;
  const forward = (horizontal ? -deltaX : -deltaY) >= 0;
  const restLength = Math.max(b0 - a0, b1 - a1);
  const distance = Math.abs(horizontal ? deltaX : deltaY);
  const stretchCap = Math.min(distance * 0.55, restLength * 0.75 + 20);

  const sample = (lag: number) => {
    const points: Array<{ offset: number; a: number; b: number; lead: number }> = [];
    let longest = 0;
    for (let i = 0; i <= TRAVEL_STEPS; i += 1) {
      const offset = i / TRAVEL_STEPS;
      const lead = easeInOut(offset);
      const trail = easeInOut(lag >= 1 ? 0 : clamp((offset - lag) / (1 - lag), 0, 1));
      const a = lerp(a0, a1, forward ? trail : lead);
      const b = lerp(b0, b1, forward ? lead : trail);
      longest = Math.max(longest, b - a - restLength);
      points.push({ offset, a, b, lead });
    }
    return { points, longest };
  };

  let path = sample(0);
  for (const lag of TRAVEL_LAGS) {
    const candidate = sample(lag);
    if (candidate.longest <= stretchCap) {
      path = candidate;
      break;
    }
  }

  const radiusRaw = window.getComputedStyle(element).borderTopLeftRadius || "0px";
  const radius = radiusRaw.endsWith("%") ? null : Math.min(parseFloat(radiusRaw) || 0, Math.min(to.width, to.height) / 2);
  // Cross axis: position and thickness ease across with the leading edge.
  const c0 = horizontal ? from.top : from.left;
  const c1 = horizontal ? to.top : to.left;
  const t0 = horizontal ? from.height : from.width;
  const t1 = horizontal ? to.height : to.width;
  // Up to 15% thinner at its longest; a wide row moving vertically gives up a few pixels, not a seventh of its width.
  const squashMax =
    path.longest > 0.5
      ? Math.min(0.15, 6 / Math.max(t0, t1)) * clamp(path.longest / (restLength * 0.6), 0, 1)
      : 0;
  const toMainStart = horizontal ? to.left : to.top;
  const toMainLength = horizontal ? to.width : to.height;

  const keyframes = path.points.map((point) => {
    const squash = path.longest > 0.5 ? 1 - squashMax * clamp((point.b - point.a - restLength) / path.longest, 0, 1) : 1;
    const thickness = lerp(t0, t1, point.lead) * squash;
    const crossStart = lerp(c0, c1, point.lead) + (lerp(t0, t1, point.lead) - thickness) / 2;
    const mainScale = clamp((point.b - point.a) / toMainLength, 0.05, 20);
    const crossScale = clamp(thickness / t1, 0.05, 20);
    const mainShift = point.a - toMainStart;
    const crossShift = crossStart - c1;
    const sx = horizontal ? mainScale : crossScale;
    const sy = horizontal ? crossScale : mainScale;
    const dx = horizontal ? mainShift : crossShift;
    const dy = horizontal ? crossShift : mainShift;
    return {
      offset: point.offset,
      transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
      borderRadius: radius === null ? null : `${(radius / sx).toFixed(2)}px / ${(radius / sy).toFixed(2)}px`,
    };
  });

  const duration = continuityDurationMs("indicator");
  const previousOrigin = element.style.transformOrigin;
  element.style.transformOrigin = "0 0";
  // Movement on the compositor; the corner correction separately, so it can never stall the move.
  const anim = element.animate(
    keyframes.map(({ offset, transform }) => ({ offset, transform })),
    { duration, easing: "linear" },
  );
  const corners =
    radius === null
      ? null
      : element.animate(
          keyframes.map(({ offset, borderRadius }) => ({ offset, borderRadius: borderRadius! })),
          { duration, easing: "linear" },
        );
  anim.finished.catch(() => undefined).finally(() => {
    corners?.cancel();
    element.style.transformOrigin = previousOrigin;
  });
  return anim;
}

/* ---------------------------------------------------------------------------------------------
 * Pattern (c): the page behind a focal panel steps back.
 * ------------------------------------------------------------------------------------------- */

const SHELL_FRAME_SELECTOR = ".app-shell-frame";
const SHELL_VARS = ["--shell-origin-y", "--shell-fixed-top", "--shell-fixed-bottom"] as const;

/**
 * Toggle background step-back on AppShell when a foreground focal panel opens.
 *
 * A transformed frame becomes the containing block of its `position: fixed` descendants (the
 * desktop sidebar, the phone bottom bar), which would otherwise jump by the scroll offset the
 * moment the frame scales. While the frame is stepped back — and until its return transition
 * has finished — these variables pin `[data-shell-fixed]` elements to where the viewport had
 * them, and aim the scale at the centre of what is on screen rather than of the whole document.
 */
function stepBackState(): ContinuityGlobalState["stepBack"] {
  const state = getState();
  if (!state.stepBack.tokens) state.stepBack.tokens = new Set();
  if (typeof state.stepBack.manual !== "boolean") state.stepBack.manual = false;
  return state.stepBack;
}

function applyShellStepBack(active: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const state = getState();
  const frame = document.querySelector<HTMLElement>(SHELL_FRAME_SELECTOR);

  const clear = () => {
    state.stepBack.cleanup?.();
    state.stepBack.cleanup = null;
    // Dropping the (identity) transform must be instant: a transition back to `none` would keep
    // the frame a containing block for its whole duration after the pins have been released.
    const settle = !!frame && root.hasAttribute("data-shell-stepback");
    if (settle) frame.style.transition = "none";
    root.removeAttribute("data-shell-stepback");
    SHELL_VARS.forEach((name) => root.style.removeProperty(name));
    if (settle) {
      void frame.offsetWidth;
      frame.style.transition = "";
    }
  };

  if (!frame || typeof window === "undefined" || prefersReducedMotionNow()) {
    state.stepBack.cleanup?.();
    state.stepBack.cleanup = null;
    if (active) root.setAttribute("data-shell-stepback", "true");
    else clear();
    return;
  }

  if (active) {
    state.stepBack.cleanup?.();
    let scheduled = 0;
    const sync = () => {
      scheduled = 0;
      // Layout offsets, not client rects: they ignore the frame's own scale.
      const top = frame.offsetTop - window.scrollY;
      root.style.setProperty("--shell-origin-y", `${(window.innerHeight / 2 - top).toFixed(1)}px`);
      root.style.setProperty("--shell-fixed-top", `${(-top).toFixed(1)}px`);
      root.style.setProperty("--shell-fixed-bottom", `${(window.innerHeight - top - frame.offsetHeight).toFixed(1)}px`);
    };
    const onScroll = () => {
      if (!scheduled) scheduled = window.requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    state.stepBack.cleanup = () => {
      if (scheduled) window.cancelAnimationFrame(scheduled);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
    root.setAttribute("data-shell-stepback", "true");
    return;
  }

  if (!root.hasAttribute("data-shell-stepback")) return;
  const scrollCleanup = state.stepBack.cleanup;
  const frameTransform = window.getComputedStyle(frame).transform;
  if (!frameTransform || frameTransform === "none") {
    clear();
    return;
  }

  // Return: the frame eases back to an identity transform (still a containing block) while the
  // pins stay, then transform and pins are released in the same frame so nothing can jump.
  root.setAttribute("data-shell-stepback", "leaving");
  const leftAt = nowMs();
  let timer = 0;
  const finish = (event?: TransitionEvent) => {
    if (event) {
      if (event.target !== frame || event.propertyName !== "transform") return;
      // An end event queued by the opening transition is not ours.
      if (nowMs() - leftAt < 60) return;
    }
    frame.removeEventListener("transitionend", finish);
    window.clearTimeout(timer);
    if (root.getAttribute("data-shell-stepback") !== "leaving") return;
    state.stepBack.cleanup = scrollCleanup;
    clear();
  };
  frame.addEventListener("transitionend", finish);
  timer = window.setTimeout(() => finish(), 700);
  state.stepBack.cleanup = () => {
    scrollCleanup?.();
    frame.removeEventListener("transitionend", finish);
    window.clearTimeout(timer);
  };
}

/**
 * Reference-counted step-back on AppShell so nested or sequential modals never clear the
 * recessed state while another foreground modal is still open.
 */
export function acquireShellStepBack(): () => void {
  const sb = stepBackState();
  const token = Symbol("shell-stepback");
  const wasActive = sb.manual || sb.tokens.size > 0;
  sb.tokens.add(token);
  const needsApply =
    !wasActive ||
    (typeof document !== "undefined" && document.documentElement.getAttribute("data-shell-stepback") !== "true");
  if (needsApply) applyShellStepBack(true);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (!sb.tokens.delete(token)) return;
    if (!sb.manual && sb.tokens.size === 0) {
      applyShellStepBack(false);
    }
  };
}

export function setShellStepBack(active: boolean): void {
  const sb = stepBackState();
  const wasActive = sb.manual || sb.tokens.size > 0;
  sb.manual = active;
  if (active) {
    const needsApply =
      !wasActive ||
      (typeof document !== "undefined" && document.documentElement.getAttribute("data-shell-stepback") !== "true");
    if (needsApply) applyShellStepBack(true);
  } else if (sb.tokens.size === 0) {
    applyShellStepBack(false);
  }
}

/** Keeps AppShell stepped back for as long as `active` is true. */
export function useShellStepBack(active = true): void {
  useLayoutEffect(() => {
    if (!active) return;
    return acquireShellStepBack();
  }, [active]);
}

/**
 * Ref callback that keeps AppShell stepped back while the attached element is mounted.
 * Ideal for Radix Portal/Presence content wrappers whose component renders even when closed.
 */
export function useShellStepBackRef<T extends HTMLElement>(
  forwardedRef?: Ref<T> | null,
): (node: T | null) => void | (() => void) {
  const forwarded = useRef(forwardedRef);
  const nodeRef = useRef<T | null>(null);

  useLayoutEffect(() => {
    if (forwarded.current === forwardedRef) return;
    if (nodeRef.current) assignRef(forwarded.current, null);
    forwarded.current = forwardedRef;
    if (nodeRef.current) assignRef(forwardedRef, nodeRef.current);
  }, [forwardedRef]);

  return useCallback((node: T | null) => {
    nodeRef.current = node;
    assignRef(forwarded.current, node);
    if (!node) return;
    const release = acquireShellStepBack();
    return () => {
      release();
      nodeRef.current = null;
      assignRef(forwarded.current, null);
    };
  }, []);
}
