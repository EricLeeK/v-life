import { useEffect, useState } from "react";
import QRCode from "qrcode";

const qrCache = new Map<string, string>();

/**
 * Renders a crisp scannable vector QR code SVG for the configured site URL.
 * Caches generated SVG markup by URL+size so studio transitions stay 60fps.
 */
export function ShareQrBadge({ url, size = 34 }: { url: string; size?: number }) {
  const normalized = url.trim() || "vlife.app";
  const targetHref = /^https?:\/\//i.test(normalized) ? normalized : `https://${normalized}`;
  const cacheKey = `${targetHref}::${size}`;
  const [svgMarkup, setSvgMarkup] = useState<string>(() => qrCache.get(cacheKey) ?? "");

  useEffect(() => {
    const cached = qrCache.get(cacheKey);
    if (cached) {
      setSvgMarkup(cached);
      return;
    }
    let cancelled = false;
    void QRCode.toString(targetHref, {
      type: "svg",
      margin: 0,
      width: size,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#FFFFFF" },
    })
      .then((svg) => {
        if (cancelled) return;
        const sized = svg.replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `);
        qrCache.set(cacheKey, sized);
        setSvgMarkup(sized);
      })
      .catch(() => {
        /* ignore malformed url while typing */
      });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, targetHref, size]);

  if (!svgMarkup) {
    return (
      <div
        aria-hidden="true"
        style={{ width: size, height: size, borderRadius: 4, background: "#F3F4F6" }}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={`QR: ${normalized}`}
      style={{ display: "block", width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
