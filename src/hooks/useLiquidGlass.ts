import { useLayoutEffect, useRef, type RefObject } from "react";
import {
  contrastFloor, decideGlass, fallbackGlass, GlassLens, LENS_MIN_SIZE, lensSupported, readBackdrop,
  rememberedInk, rememberInk, type GlassBackdrop, type GlassInk, type Rgb,
} from "@/lib/liquidGlass";

export type GlassSurface = {
  selector: string;
  layer?: string;
  lens?: boolean;
  /** Neighbours with this key use one ink choice while retaining their local density. */
  group?: string;
};

type Options = {
  backdrop: GlassBackdrop | null;
  surfaces: GlassSurface[];
  settled?: (layer: HTMLElement) => boolean;
  resampleMs?: number;
};

type Entry = {
  layer: HTMLElement;
  spec: GlassSurface;
  key: string;
  ink?: GlassInk;
  lens?: GlassLens;
  geometry?: string;
};

function grid(source: GlassBackdrop | null, bounds: DOMRect | undefined, box: DOMRect) {
  if (!source || !bounds || !box.width || !box.height) return [];
  const points: Rgb[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const rgb = source.sample(box.left + box.width * (col + .5) / 5, box.top + box.height * (row + .5) / 3, bounds);
      if (!rgb) return [];
      points.push(rgb);
    }
  }
  return points;
}

export function useLiquidGlass(root: RefObject<HTMLElement>, { backdrop, surfaces, settled, resampleMs = 1500 }: Options) {
  const scheduleRender = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    const host = root.current;
    if (!host) return;
    const entries = new Map<HTMLElement, Entry>();
    const groupInk = new Map<string, GlassInk>();
    const reduced = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const forced = window.matchMedia("(forced-colors: active)");
    const supportsLens = lensSupported();
    let awaitingImage = Boolean(backdrop);
    let disposed = false;
    let frame = 0;

    function refreshLens(entry: Entry, enabled: boolean) {
      const { layer } = entry;
      if (!entry.spec.lens || !supportsLens) return;
      const width = layer.offsetWidth, height = layer.offsetHeight;
      const style = getComputedStyle(layer);
      const usable = enabled && !forced.matches && !reduced.matches && Math.min(width, height) >= LENS_MIN_SIZE &&
        style.willChange === "auto" && style.transform === "none" && !layer.getAnimations().some(a => a.playState === "running") &&
        settled?.(layer) !== false;
      if (!usable) {
        layer.removeAttribute("data-glass-lens");
        entry.geometry = undefined;
        return;
      }
      const radii = {
        tl: parseFloat(style.borderTopLeftRadius), tr: parseFloat(style.borderTopRightRadius),
        bl: parseFloat(style.borderBottomLeftRadius), br: parseFloat(style.borderBottomRightRadius),
      };
      const shape = style.getPropertyValue("corner-shape") || "round";
      const geometry = [width, height, ...Object.values(radii), shape].join("/");
      if (entry.geometry === geometry) return;
      entry.geometry = geometry;
      const lens = entry.lens ??= new GlassLens();
      layer.removeAttribute("data-glass-lens");
      void lens.layout(width, height, radii, shape).then(placed => {
        if (placed && !disposed && layer.isConnected && entry.geometry === geometry) {
          layer.style.setProperty("--glass-lens", `url(#${lens.id})`);
          layer.dataset.glassLens = "on";
        }
      }).catch(() => { /* Keep the CSS material when the map cannot decode. */ });
    }

    function sync() {
      frame = 0;
      if (disposed) return;
      const seen = new Set<HTMLElement>();
      for (const spec of surfaces) {
        host.querySelectorAll<HTMLElement>(spec.selector).forEach(surface => {
          seen.add(surface);
          if (entries.has(surface)) return;
          const layer = (spec.layer && surface.querySelector<HTMLElement>(spec.layer)) || surface;
          const key = spec.group || surface.dataset.chatSender || spec.selector;
          entries.set(surface, { spec, layer, key, ink: rememberedInk(key) });
          layer.dataset.glass = "";
          resize?.observe(surface);
        });
      }
      for (const [surface, entry] of entries) {
        if (seen.has(surface)) continue;
        entry.lens?.dispose();
        resize?.unobserve(surface);
        entries.delete(surface);
      }

      const dark = document.documentElement.classList.contains("dark");
      const bounds = backdrop?.bounds();
      const viewport = host.getBoundingClientRect();
      const groups = new Map<string, Rgb[]>();
      const visible = Array.from(entries).flatMap(([surface, entry]) => {
        const box = surface.getBoundingClientRect();
        if (box.bottom < viewport.top || box.top > viewport.bottom || !box.height) {
          if (entry.lens) refreshLens(entry, false);
          return [];
        }
        const points = grid(backdrop, bounds, box);
        if (entry.spec.group) groups.set(entry.key, [...(groups.get(entry.key) || []), ...points]);
        return [{ surface, entry, points }];
      });
      const decisions = new Map<string, GlassInk>();
      for (const [key, points] of groups) {
        if (!points.length) continue;
        const previous = groupInk.get(key) ?? rememberedInk(key);
        const ink = decideGlass(readBackdrop(points), previous, dark).ink;
        decisions.set(key, ink);
        if (!dark) groupInk.set(key, ink);
      }
      for (const { surface, entry, points } of visible) {
        const previous = entry.ink;
        let decision = fallbackGlass(dark);
        if (awaitingImage && !dark && previous) decision.ink = previous;
        let floor = 0;
        if (points.length) {
          decision = decideGlass(readBackdrop(points), previous, dark, decisions.get(entry.key));
          const { ink } = decision;
          const secondary = !!surface.querySelector('[data-chat-status="executed"], [data-glass-secondary]');
          const danger = surface.matches(".cirrus-menu") || !!surface.querySelector('[data-chat-status="error"]');
          floor = contrastFloor(points, decision, dark, secondary, danger);
          if (!dark && ink !== previous) { rememberInk(ink, entry.key); entry.ink = ink; }
        }
        if (surface.dataset.glassInk !== decision.ink) surface.dataset.glassInk = decision.ink;
        for (const [key, value] of Object.entries({
          "--glass-density": decision.density, "--glass-saturate-kept": decision.saturation, "--glass-contrast-alpha": floor,
        })) {
          const next = value.toFixed(2);
          if (surface.style.getPropertyValue(key) !== next) surface.style.setProperty(key, next);
        }
        refreshLens(entry, true);
      }
    }
    function schedule() { if (!disposed && !frame) frame = requestAnimationFrame(sync); }
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    resize?.observe(host);
    const theme = new MutationObserver(schedule);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    reduced.addEventListener("change", schedule);
    forced.addEventListener("change", schedule);
    host.addEventListener("scroll", schedule, true);
    host.addEventListener("animationstart", schedule);
    host.addEventListener("animationend", schedule);
    host.addEventListener("transitionend", schedule);
    window.addEventListener("resize", schedule);
    void backdrop?.ready.then(() => { awaitingImage = false; schedule(); });
    const timer = window.setInterval(() => { if (!document.hidden) schedule(); }, resampleMs);
    scheduleRender.current = schedule;
    sync();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      resize?.disconnect();
      theme.disconnect();
      reduced.removeEventListener("change", schedule);
      forced.removeEventListener("change", schedule);
      host.removeEventListener("scroll", schedule, true);
      host.removeEventListener("animationstart", schedule);
      host.removeEventListener("animationend", schedule);
      host.removeEventListener("transitionend", schedule);
      window.removeEventListener("resize", schedule);
      entries.forEach(({ lens, layer }) => { lens?.dispose(); layer.removeAttribute("data-glass-lens"); });
    };
  }, [root, backdrop, surfaces, settled, resampleMs]);
  useLayoutEffect(() => { scheduleRender.current?.(); });
}
