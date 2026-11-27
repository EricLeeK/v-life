import { describe, expect, it } from "vitest";
import { clampRadii, contrastFloor, fallbackGlass, decideGlass, lensScale, readBackdrop, rimBend, rimWidth, type Rgb } from "./liquidGlass";

describe("rim lens geometry", () => {
  it("sizes the rim by the short side, between 4px and 44px", () => {
    expect(rimWidth(400, 300)).toBe(44);
    expect(rimWidth(200, 70)).toBe(20);
    expect(rimWidth(10, 10)).toBe(4);
  });

  it("bends hardest at the edge and not at all past the rim", () => {
    expect(rimBend(0, 20)).toBeCloseTo(22);
    expect(rimBend(10, 20)).toBeCloseTo(22 * 0.5 ** 2.6);
    expect(rimBend(20, 20)).toBe(0);
    expect(rimBend(30, 20)).toBe(0);
    expect(lensScale(20)).toBeCloseTo(44);
  });

  it("clamps radii the way CSS does when corners would overlap", () => {
    expect(clampRadii(38, 30, { tl: 19, tr: 19, br: 19, bl: 19 })).toEqual({ tl: 15, tr: 15, br: 15, bl: 15 });
    expect(clampRadii(200, 60, { tl: 19, tr: 5, br: 5, bl: 19 })).toEqual({ tl: 19, tr: 5, br: 5, bl: 19 });
  });
});

describe("adapting to the background", () => {
  const flat = (rgb: Rgb) => Array.from({ length: 15 }, () => rgb);

  it("drops the two darkest and two brightest points", () => {
    const points: Rgb[] = [...flat([100, 100, 100]).slice(4), [0, 0, 0], [0, 0, 0], [255, 255, 255], [255, 255, 255]];
    const reading = readBackdrop(points);
    expect(reading.luminance).toBeCloseTo(100 / 255);
    expect(reading.texture).toBe(0);
  });

  it("uses light ink under 0.5 in light mode, with a ±0.05 band against flicker", () => {
    const at = (l: number) => ({ luminance: l, texture: 0, chroma: 0 });
    expect(decideGlass(at(0.4), undefined, false).ink).toBe("light");
    expect(decideGlass(at(0.6), undefined, false).ink).toBe("dark");
    expect(decideGlass(at(0.53), "light", false).ink).toBe("light");
    expect(decideGlass(at(0.47), "dark", false).ink).toBe("dark");
    expect(decideGlass(at(0.9), "dark", true).ink).toBe("light");
  });

  it("thickens with texture and keeps less saturation over vivid color", () => {
    const calm = decideGlass({ luminance: 0.2, texture: 0, chroma: 0 }, "light", false);
    const busy = decideGlass({ luminance: 0.2, texture: 0.4, chroma: 0.6 }, "light", false);
    expect(calm.density).toBeCloseTo(0.55 * 0.2);
    expect(busy.density).toBeGreaterThan(calm.density);
    expect(busy.saturation).toBeCloseTo(0.55);
    expect(decideGlass({ luminance: 0.2, texture: 0, chroma: 1 }, "light", false).saturation).toBe(0.45);
  });
});

describe("readability and theme fallback", () => {
  it("protects small secondary lettering even when a highlight was trimmed from the average", () => {
    const points: Rgb[] = Array.from({ length: 14 }, () => [18, 26, 46]);
    const decision = decideGlass(readBackdrop(points), undefined, false);
    expect(contrastFloor(points, decision, false, true, false)).toBe(0);
    points.push([255, 255, 255]);
    expect(contrastFloor(points, decision, false, true, false)).toBeGreaterThan(.30);
  });

  it("uses theme ink and full density for an unreadable scene", () => {
    expect(fallbackGlass(false)).toEqual({ ink: "dark", density: 1, saturation: 1 });
    expect(fallbackGlass(true)).toEqual({ ink: "light", density: 1, saturation: 1 });
  });

  it("shares ink within a group and keeps density local to each surface", () => {
    const reading = { luminance: .58, chroma: .12, texture: .25 };
    expect(decideGlass(reading, undefined, false, "light").ink).toBe("light");
    expect(decideGlass(reading, undefined, true, "dark").ink).toBe("light");
  });
});
