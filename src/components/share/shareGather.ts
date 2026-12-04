import { prefersReducedMotionNow } from "@/lib/continuity";

export interface LiveSourceCandidate {
  el: HTMLElement;
  rect: DOMRect;
  radius: number;
  background: string;
  text: string;
  area: number;
}

export interface MorphPair {
  id: string;
  sourceEl: HTMLElement;
  targetEl: HTMLElement;
  sourceRect: DOMRect;
  targetRect: DOMRect;
  sourceRadius: number;
  targetRadius: number;
  sourceBg: string;
  targetBg: string;
  delayMs: number;
}

function resolveOpaqueBackground(el: HTMLElement | null): string {
  let curr: HTMLElement | null = el;
  while (curr && curr !== document.documentElement) {
    const bg = window.getComputedStyle(curr).backgroundColor;
    if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
      return bg;
    }
    curr = curr.parentElement;
  }
  return window.getComputedStyle(document.body).backgroundColor || "#ffffff";
}

function parseRadius(el: HTMLElement): number {
  const raw = parseFloat(window.getComputedStyle(el).borderRadius || "12");
  return Number.isFinite(raw) ? raw : 12;
}

function normalizeText(el: HTMLElement): string {
  return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Captures real visible DOM blocks inside <main> at the exact moment the user clicks
 * the share icon. Batched reads only — zero DOM mutations.
 */
export function captureLivePageSources(triggerEl: HTMLElement | null): LiveSourceCandidate[] {
  if (typeof window === "undefined" || prefersReducedMotionNow()) return [];
  const root = document.querySelector("main") ?? document.body;
  if (!root) return [];

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw <= 0 || vh <= 0) return [];

  const rawNodes = Array.from(
    root.querySelectorAll<HTMLElement>(
      'h1, h2, h3, section, article, li, [data-search-id], [data-slot="card"], .glass-card, .bento-card, [class*="rounded-lg"], [class*="rounded-xl"], [class*="rounded-2xl"], [class*="rounded-surface"], [class*="rounded-card"], [class*="border-b"], div',
    ),
  );

  const seen = new Set<HTMLElement>();
  const candidates: LiveSourceCandidate[] = [];

  for (const el of rawNodes) {
    if (seen.has(el)) continue;
    seen.add(el);

    if (triggerEl && (el.contains(triggerEl) || triggerEl.contains(el))) continue;
    if (el.closest('nav, [role="dialog"], [data-radix-popper-content-wrapper], .page-header')) continue;
    if (el.tagName === "BUTTON" && el.getBoundingClientRect().height < 42) continue;

    const isHeading = el.tagName === "H1" || el.tagName === "H2" || el.tagName === "H3";
    const rect = el.getBoundingClientRect();
    if (isHeading) {
      if (rect.width < 48 || rect.height < 20) continue;
    } else {
      if (rect.width < 96 || rect.height < 32) continue;
    }
    if (rect.width > vw * 0.92 || rect.height > vh * 0.56) continue;
    if (rect.bottom <= 48 || rect.top >= vh - 16 || rect.right <= 12 || rect.left >= vw - 12) continue;

    const area = rect.width * rect.height;
    if (!isHeading && area < 3_400) continue;
    if (area > 340_000) continue;

    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity || "1") < 0.2) continue;

    // Require visual identity (border, opaque card fill, heading, list row, or section) so we pick real UI cards/rows/titles
    const hasBg = style.backgroundColor && style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent";
    const hasBorder = parseFloat(style.borderTopWidth || "0") > 0 || parseFloat(style.borderBottomWidth || "0") > 0;
    const isSemanticRow = isHeading || el.tagName === "LI" || el.tagName === "ARTICLE" || el.tagName === "SECTION" || el.hasAttribute("data-search-id");
    if (!hasBg && !hasBorder && !isSemanticRow) continue;

    const text = normalizeText(el);
    if (text.length < 2) continue;

    candidates.push({
      el,
      rect,
      radius: parseRadius(el),
      background: hasBg ? style.backgroundColor : resolveOpaqueBackground(el),
      text,
      area,
    });
  }

  // Sort smallest-area first so exact row/card beats giant outer section
  candidates.sort((a, b) => a.area - b.area);
  return candidates;
}

/**
 * Matches each real Share Card target element ([data-share-match]) 1-to-1 with its
 * corresponding real source element on the underlying page.
 */
export function matchSourceToTargets(
  sources: LiveSourceCandidate[],
  cardFrameEl: HTMLElement,
  maxPairs = 6,
): MorphPair[] {
  if (sources.length === 0) return [];

  const targetEls = Array.from(cardFrameEl.querySelectorAll<HTMLElement>("[data-share-match]"));
  if (targetEls.length === 0) return [];

  const usedSources: LiveSourceCandidate[] = [];
  const pairs: MorphPair[] = [];

  for (const targetEl of targetEls) {
    if (pairs.length >= maxPairs) break;

    const rawMatch = (targetEl.dataset.shareMatch || "").trim().toLowerCase();
    if (!rawMatch) continue;
    const needles = rawMatch
      .split("|")
      .map((s) => s.trim())
      .filter((s) => s.length >= 1);
    if (needles.length === 0) continue;

    const targetRect = targetEl.getBoundingClientRect();
    if (targetRect.width < 40 || targetRect.height < 20) continue;

    // Find tightest real page element matching any needle without overlapping already-claimed sources
    let best: LiveSourceCandidate | null = null;
    for (const needle of needles) {
      for (const cand of sources) {
        if (!cand.text.includes(needle)) continue;
        // Skip if this element is nested inside or wraps an already-claimed source
        const conflicts = usedSources.some(
          (u) => u.el === cand.el || u.el.contains(cand.el) || cand.el.contains(u.el),
        );
        if (conflicts) continue;
        best = cand;
        break;
      }
      if (best) break;
    }

    if (!best) continue;
    usedSources.push(best);

    pairs.push({
      id: `morph-${pairs.length}`,
      sourceEl: best.el,
      targetEl,
      sourceRect: best.rect,
      targetRect,
      sourceRadius: best.radius,
      targetRadius: parseRadius(targetEl),
      sourceBg: best.background,
      targetBg: resolveOpaqueBackground(targetEl),
      delayMs: pairs.length * 28,
    });
  }

  return pairs;
}

/**
 * Sanitizes a cloned DOM tree so it never duplicates IDs or steals pointer/focus events.
 */
export function sanitizeMorphClone(node: HTMLElement, width: number, height: number): HTMLElement {
  const clone = node.cloneNode(true) as HTMLElement;
  clone.removeAttribute("id");
  clone.querySelectorAll("[id]").forEach((child) => child.removeAttribute("id"));
  clone.style.margin = "0";
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.minWidth = `${width}px`;
  clone.style.minHeight = `${height}px`;
  clone.style.maxWidth = `${width}px`;
  clone.style.maxHeight = `${height}px`;
  clone.style.boxSizing = "border-box";
  clone.style.pointerEvents = "none";
  clone.style.opacity = "1";
  clone.style.visibility = "visible";
  clone.style.transform = "none";
  clone.style.transition = "none";
  clone.style.animation = "none";
  return clone;
}
