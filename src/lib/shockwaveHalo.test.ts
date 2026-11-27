import { describe, expect, it } from "vitest";
import {
  HALO_PALETTES,
  HALO_POINT_START_RADIUS,
  HALO_START_RADIUS,
  haloGrowthForViewport,
  haloRadius,
  haloStrength,
  pillSpringProgress,
  resolveHaloGeometry,
} from "./shockwaveHalo";

describe("shockwaveHalo math", () => {
  it("computes radius monotonically from startRadius to startRadius + growth", () => {
    const growth = haloGrowthForViewport(1440, 900);
    expect(growth).toBeGreaterThan(900);
    expect(haloRadius(0, HALO_START_RADIUS, growth)).toBeCloseTo(HALO_START_RADIUS, 4);
    expect(haloRadius(1, HALO_START_RADIUS, growth)).toBeCloseTo(HALO_START_RADIUS + growth, 4);
    // Fast start: past halfway before t = 0.2
    const at20 = haloRadius(0.2, HALO_START_RADIUS, growth) - HALO_START_RADIUS;
    expect(at20 / growth).toBeGreaterThan(0.7);
  });

  it("ramps strength rapidly and reaches 0 at t=0 and t=1", () => {
    expect(haloStrength(0)).toBe(0);
    expect(haloStrength(0.03)).toBeGreaterThan(0.95);
    expect(haloStrength(1)).toBeCloseTo(0, 6);
  });

  it("computes pill spring progress cleanly from 0 to 1", () => {
    expect(pillSpringProgress(0)).toBe(0);
    expect(pillSpringProgress(1)).toBe(1);
    // Slight natural overshoot near settling
    expect(pillSpringProgress(0.6)).toBeGreaterThan(0.95);
  });

  it("provides dark and light 4-ring RGB tuples for all four palettes", () => {
    for (const name of ["aurora", "halo", "frost", "spark"] as const) {
      expect(HALO_PALETTES[name].dark).toHaveLength(4);
      expect(HALO_PALETTES[name].light).toHaveLength(4);
    }
  });

  it("resolves bottom-arc and point origins cleanly past the farthest viewport corner", () => {
    const bottom = resolveHaloGeometry(1440, 900, { kind: "bottom" });
    expect(bottom.cx).toBe(720);
    expect(bottom.cy).toBe(900 + HALO_START_RADIUS);
    expect(bottom.startRadius).toBe(HALO_START_RADIUS);
    expect(bottom.growth).toBe(haloGrowthForViewport(1440, 900));

    const point = resolveHaloGeometry(1440, 900, { kind: "point", x: 1200, y: 80 });
    expect(point.cx).toBe(1200);
    expect(point.cy).toBe(80);
    expect(point.startRadius).toBe(HALO_POINT_START_RADIUS);
    const farthestCorner = Math.hypot(1200, 900 - 80);
    expect(point.startRadius + point.growth).toBeGreaterThan(farthestCorner + 200);
  });
});
