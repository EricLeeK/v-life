import { useId, useMemo } from "react";
import { render, secondary } from "@/vendor/kubai/kit.mjs";
import { duotoneIcons } from "@/components/icons/duotoneIcons.js";

export type KubaiName = keyof typeof duotoneIcons;

interface KubaiGlyphProps {
  name: KubaiName;
  size?: number;
  color?: string;
  className?: string;
}

/**
 * Renders a static 16-grid Kubai Duotone SVG glyph using V-Life's native kit.mjs engine.
 * Safe for DOM-to-PNG screenshot serialization because every mask/clip ID is scoped per instance.
 */
export function KubaiGlyph({ name, size = 18, color, className }: KubaiGlyphProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const markup = useMemo(() => {
    const drawing = duotoneIcons[name];
    if (!drawing) return "";
    const primary = color || drawing.accent || "#4F6BF6";
    const tint = primary === "#FFFFFF" ? "rgba(255,255,255,0.45)" : secondary(primary, 0.42);
    return render(drawing, { size, a: primary, b: tint, id: `sg-${safeId}` });
  }, [name, size, color, safeId]);

  return (
    <span
      aria-hidden="true"
      className={className}
      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", lineHeight: 1, flexShrink: 0 }}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
