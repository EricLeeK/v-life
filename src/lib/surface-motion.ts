export function preserveSurfaceExitFrame(surface: HTMLElement | null) {
  if (!surface) return;
  const frame = getComputedStyle(surface);
  surface.style.setProperty("--continuity-exit-opacity", frame.opacity);
  surface.style.setProperty("--continuity-exit-transform", frame.transform === "none" ? "scale(1)" : frame.transform);
}
