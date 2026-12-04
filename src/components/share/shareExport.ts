import { domToBlob, domToPng } from "modern-screenshot";
import type { ShareQrMode } from "./shareModels";

const SHARE_FONT_STYLESHEETS = [
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Nunito:wght@600;700;800;900&display=swap",
  "https://chinese-fonts-cdn.netlify.app/packages/mkwtyt/dist/MaoKenTangYuan/result.css",
] as const;

let fontsInjectedPromise: Promise<boolean> | null = null;
const sheetTextCache = new Map<string, string>();
const woff2DataCache = new Map<string, string>();

/**
 * Lazily injects Nunito + MaoKenTangYuan stylesheets only when a user opens
 * the Share Card UI, keeping the rest of V-Life's initial load untouched.
 */
export function ensureShareFontsLoaded(): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  if (fontsInjectedPromise) return fontsInjectedPromise;

  const requests = SHARE_FONT_STYLESHEETS.map(href => new Promise<boolean>(resolve => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.crossOrigin = "anonymous";
    link.href = href;
    link.onload = () => resolve(true);
    link.onerror = () => resolve(false);
    document.head.appendChild(link);
  }));
  fontsInjectedPromise = Promise.all(requests).then(results => results.every(Boolean));

  return fontsInjectedPromise;
}

export async function waitForShareFonts(sample: string): Promise<boolean> {
  const fonts = document.fonts;
  if (!fonts?.load) return false;
  let deadline: number | undefined;
  try {
    return await Promise.race([
      new Promise<false>(resolve => { deadline = window.setTimeout(() => resolve(false), 1600); }),
      ensureShareFontsLoaded().then(async ready => {
        if (!ready) return false;
        const latin = "0123456789.%¥$hmkcalVLife";
        await Promise.all([
          ...[600, 700, 800, 900].map(weight => fonts.load(`${weight} 20px Nunito`, latin)),
          ...[500, 700].map(weight => fonts.load(`${weight} 16px "JetBrains Mono"`, latin)),
          fonts.load('400 20px "MaoKenTangYuan (beta)"', sample),
        ]);
        await fonts.ready;
        return true;
      }).catch(() => false),
    ]);
  } finally {
    window.clearTimeout(deadline);
  }
}

function parseUnicodeRanges(rangeStr?: string): Array<[number, number]> {
  if (!rangeStr) return [[0, 0x10ffff]];
  return rangeStr.split(",").map((raw) => {
    const part = raw.trim().replace(/^U\+/i, "");
    if (part.includes("-")) {
      const [a, b] = part.split("-");
      return [parseInt(a, 16), parseInt(b, 16)];
    }
    if (part.includes("?")) {
      return [parseInt(part.replace(/\?/g, "0"), 16), parseInt(part.replace(/\?/g, "F"), 16)];
    }
    const v = parseInt(part, 16);
    return [v, v];
  });
}

function rangeMatchesText(rangeStr: string | undefined, codePoints: number[]): boolean {
  const ranges = parseUnicodeRanges(rangeStr);
  for (const cp of codePoints) {
    for (const [min, max] of ranges) {
      if (cp >= min && cp <= max) return true;
    }
  }
  return false;
}

async function fetchSheetText(url: string): Promise<string> {
  const cached = sheetTextCache.get(url);
  if (cached) return cached;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font CSS ${res.status}`);
  const text = await res.text();
  sheetTextCache.set(url, text);
  return text;
}

async function toBase64DataUrl(url: string): Promise<string> {
  const cached = woff2DataCache.get(url);
  if (cached) return cached;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font asset ${res.status}`);
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  woff2DataCache.set(url, dataUrl);
  return dataUrl;
}

/**
 * Extracts only the @font-face unicode-range slices actually used by the card node,
 * embeds them as base64 data URLs, and keeps MaoKenTangYuan at weight 400 so browser
 * synthetic bolding remains active inside SVG foreignObject exports.
 */
async function buildCardFontEmbedCSS(node: HTMLElement): Promise<string> {
  const sample = `${node.innerText || ""}0123456789.%¥$hmkcalVLife`;
  const codePoints = Array.from(new Set(Array.from(sample).map((ch) => ch.codePointAt(0) ?? 0)));
  const outBlocks: string[] = [];

  await Promise.all(
    SHARE_FONT_STYLESHEETS.map(async (cssUrl) => {
      try {
        const css = await fetchSheetText(cssUrl);
        const blocks: string[] = css.match(/@font-face\s*\{[^}]+\}/g) ?? [];
        const matched = blocks.filter((block) => {
          const urMatch = block.match(/unicode-range\s*:\s*([^;]+)/i);
          return !urMatch || rangeMatchesText(urMatch[1], codePoints);
        });
        await Promise.all(
          matched.map(async (block) => {
            const urlMatch = block.match(/url\(["']?([^"')]+?\.(?:woff2|woff|ttf|otf))["']?\)/i);
            if (!urlMatch) return;
            const absUrl = new URL(urlMatch[1], cssUrl).href;
            const dataUrl = await toBase64DataUrl(absUrl);
            let out = block.replace(/url\(["']?[^"')]+["']?\)/i, `url("${dataUrl}")`);
            out = out.replace(/local\([^)]+\)\s*,\s*/gi, "");
            outBlocks.push(out);
          }),
        );
      } catch {
        // Offline or blocked CDN: gracefully fall back to system fonts
      }
    }),
  );

  return outBlocks.join("\n");
}

function buildExportOptions(cssText: string, qrMode: ShareQrMode) {
  return {
    scale: 2,
    font: cssText ? { preferredFormat: "woff2" as const, cssText } : undefined,
    filter: (el: Node) => {
      if (!(el instanceof HTMLElement)) return true;
      const { shareExclude, shareQr } = el.dataset;
      return shareExclude !== "true" && (shareQr === undefined || shareQr === qrMode);
    },
    onCloneNode: (clone: Node) => {
      if (!(clone instanceof HTMLElement)) return;
      const footerLayer = clone.querySelector<HTMLElement>("[data-share-qr]");
      // Export the selected endpoint even if the preview is still fading.
      if (footerLayer) {
        footerLayer.style.transition = "none";
        footerLayer.style.opacity = "1";
      }
    },
  };
}

export async function exportShareCardPng(
  node: HTMLElement,
  filename: string,
  qrMode: ShareQrMode,
): Promise<void> {
  const fallback = node.closest("[data-share-fonts=fallback]");
  if (!fallback) await waitForShareFonts(node.textContent ?? "");
  const cssText = fallback ? "" : await buildCardFontEmbedCSS(node);
  const dataUrl = await domToPng(node, buildExportOptions(cssText, qrMode));
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function copyShareCardPng(node: HTMLElement, qrMode: ShareQrMode): Promise<void> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    throw new Error("CLIPBOARD_UNSUPPORTED");
  }
  const fallback = node.closest("[data-share-fonts=fallback]");
  if (!fallback) await waitForShareFonts(node.textContent ?? "");
  const cssText = fallback ? "" : await buildCardFontEmbedCSS(node);
  const blob = await domToBlob(node, buildExportOptions(cssText, qrMode));
  if (!blob) throw new Error("BLOB_EMPTY");
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
