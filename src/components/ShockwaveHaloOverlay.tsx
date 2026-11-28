import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import {
  HALO_DURATION_MS,
  HALO_FRAGMENT_SHADER,
  HALO_PALETTES,
  HALO_REDUCED_DURATION_MS,
  HALO_VERTEX_SHADER,
  captureViewportLinesMask,
  captureViewportSnapshot,
  haloRadius,
  haloStrength,
  resolveHaloGeometry,
  type HaloOrigin,
  type HaloPaletteName,
  type RGB,
} from "@/lib/shockwaveHalo";
import { prefersReducedMotionNow } from "@/lib/continuity";

interface ShockwaveHaloOverlayProps {
  /** Incrementing trigger token to start a fullscreen shockwave sweep. Ignored while running. */
  triggerId: number;
  /** Wavefront origin: bottom-center arc (pill) or a point inside the viewport (button). */
  origin?: HaloOrigin;
  /** Optional palette override; defaults to Aurora. */
  palette?: HaloPaletteName;
  /**
   * "modal" (default, used by AIChatPanel): progressively blurs & tints behind the wave for modal handoff.
   * "sweep" (used on /welcome): sweeps color rings, bend, split & glints without blurring/tinting the page.
   */
  mode?: "modal" | "sweep";
  /** Optional className override (e.g. z-index below sticky header so toolbars stay clear). */
  className?: string;
  /** Called once the wavefront clears the lower region (~24% progress) so UI content can float in. */
  onWaveReveal?: () => void;
  /** Called with wavefront radius/center in fallback mode so CSS backdrop-filter mask can sync. */
  onFallbackWaveProgress?: (state: { active: boolean; radius: number; cx: number; cy: number }) => void;
  /** Called when the sweep finishes and the static blur backdrop can take over cleanly. */
  onSweepComplete?: () => void;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RGB, b: RGB, t: number): [number, number, number] {
  return [lerp(a[0], b[0], t) / 255, lerp(a[1], b[1], t) / 255, lerp(a[2], b[2], t) / 255];
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export function ShockwaveHaloOverlay({
  triggerId,
  origin = { kind: "bottom" },
  palette = "aurora",
  mode = "modal",
  className = "fixed inset-0 z-[52] h-full w-full pointer-events-none",
  onWaveReveal,
  onFallbackWaveProgress,
  onSweepComplete,
}: ShockwaveHaloOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runningRef = useRef(false);
  const lastTriggerRef = useRef(0);
  const originRef = useRef<HaloOrigin>(origin);
  originRef.current = origin;
  const { resolvedTheme } = useTheme();
  const isDarkRef = useRef(resolvedTheme === "dark");
  const darkBlendRef = useRef(resolvedTheme === "dark" ? 1 : 0);

  const callbacksRef = useRef({ onWaveReveal, onFallbackWaveProgress, onSweepComplete });
  callbacksRef.current = { onWaveReveal, onFallbackWaveProgress, onSweepComplete };

  useEffect(() => {
    isDarkRef.current = resolvedTheme === "dark";
  }, [resolvedTheme]);

  useEffect(() => {
    if (triggerId <= 0 || triggerId === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerId;

    // Ignore re-triggers while a shockwave is already running
    if (runningRef.current) return;
    runningRef.current = true;

    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") {
      runningRef.current = false;
      callbacksRef.current.onWaveReveal?.();
      callbacksRef.current.onSweepComplete?.();
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const reduced = prefersReducedMotionNow();
    const activeOrigin = originRef.current;
    const geom = resolveHaloGeometry(width, height, activeOrigin);

    const finish = () => {
      if (canvas) {
        canvas.style.display = "none";
        canvas.style.mixBlendMode = "";
      }
      runningRef.current = false;
      callbacksRef.current.onFallbackWaveProgress?.({ active: false, radius: 0, cx: geom.cx, cy: geom.cy });
      callbacksRef.current.onSweepComplete?.();
    };

    // Reduced motion: no bend, no split, no glints; fade in & out in place at half strength over 600ms
    if (reduced) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) {
        callbacksRef.current.onWaveReveal?.();
        finish();
        return;
      }
      canvas.style.display = "block";
      callbacksRef.current.onWaveReveal?.();
      const reducedCx = activeOrigin.kind === "point" ? geom.cx * dpr : canvas.width * 0.5;
      const reducedCy = activeOrigin.kind === "point" ? geom.cy * dpr : canvas.height * 0.9;
      const start = performance.now();
      const stepReduced = (now: number) => {
        if (cancelled) return;
        const t = Math.min(1, (now - start) / HALO_REDUCED_DURATION_MS);
        const alpha = Math.sin(Math.PI * t) * 0.5;
        const targetDark = isDarkRef.current ? 1 : 0;
        darkBlendRef.current += (targetDark - darkBlendRef.current) * 0.14;
        const colors = HALO_PALETTES[palette];
        const c0 = lerpRgb(colors.light[0], colors.dark[0], darkBlendRef.current);
        const c2 = lerpRgb(colors.light[2], colors.dark[2], darkBlendRef.current);

        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        const grad = ctx2d.createRadialGradient(
          reducedCx,
          reducedCy,
          canvas.width * 0.05,
          reducedCx,
          reducedCy,
          Math.max(canvas.width, canvas.height) * 0.85,
        );
        grad.addColorStop(0, `rgba(${Math.round(c0[0] * 255)}, ${Math.round(c0[1] * 255)}, ${Math.round(c0[2] * 255)}, ${(alpha * 0.22).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${Math.round(c2[0] * 255)}, ${Math.round(c2[1] * 255)}, ${Math.round(c2[2] * 255)}, ${(alpha * 0.14).toFixed(3)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, canvas.width, canvas.height);

        if (t < 1) {
          rafId = window.requestAnimationFrame(stepReduced);
        } else {
          finish();
        }
      };
      rafId = window.requestAnimationFrame(stepReduced);
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(rafId);
        runningRef.current = false;
      };
    }

    // Full WebGL2 fullscreen sweep
    (async () => {
      const linesCanvas = captureViewportLinesMask(width, height, dpr);
      const snapshot = await captureViewportSnapshot(width, height, dpr);
      if (cancelled) return;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const gl = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: false,
        antialias: false,
        powerPreference: "high-performance",
      });

      if (!gl) {
        // Non-WebGL2 fallback: let CSS backdrop blur fade in smoothly
        callbacksRef.current.onWaveReveal?.();
        finish();
        return;
      }

      const vs = compileShader(gl, gl.VERTEX_SHADER, HALO_VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, HALO_FRAGMENT_SHADER);
      const prog = gl.createProgram();
      if (!vs || !fs || !prog) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        if (prog) gl.deleteProgram(prog);
        callbacksRef.current.onWaveReveal?.();
        finish();
        return;
      }

      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.deleteProgram(prog);
        callbacksRef.current.onWaveReveal?.();
        finish();
        return;
      }

      const pageTex = createTexture(gl);
      const blurTex = createTexture(gl);
      const linesTex = createTexture(gl);
      if (!pageTex || !blurTex || !linesTex) {
        callbacksRef.current.onWaveReveal?.();
        finish();
        return;
      }

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      const hasSnapshot = !!snapshot;
      if (snapshot) {
        gl.bindTexture(gl.TEXTURE_2D, pageTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshot.sharpCanvas);
        gl.bindTexture(gl.TEXTURE_2D, blurTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshot.blurCanvas);
      } else {
        // Upload 1x1 dummy pixel so samplers are valid in fallback mode
        const empty = new Uint8Array([0, 0, 0, 0]);
        gl.bindTexture(gl.TEXTURE_2D, pageTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, empty);
        gl.bindTexture(gl.TEXTURE_2D, blurTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, empty);
      }

      gl.bindTexture(gl.TEXTURE_2D, linesTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, linesCanvas);

      const uPageTex = gl.getUniformLocation(prog, "uPageTex");
      const uBlurTex = gl.getUniformLocation(prog, "uBlurTex");
      const uLinesTex = gl.getUniformLocation(prog, "uLinesTex");
      const uSize = gl.getUniformLocation(prog, "uSize");
      const uCenter = gl.getUniformLocation(prog, "uCenter");
      const uRadius = gl.getUniformLocation(prog, "uRadius");
      const uStrength = gl.getUniformLocation(prog, "uStrength");
      const uIsDark = gl.getUniformLocation(prog, "uIsDark");
      const uHasSnapshot = gl.getUniformLocation(prog, "uHasSnapshot");
      const uSweepOnly = gl.getUniformLocation(prog, "uSweepOnly");
      const uRing0 = gl.getUniformLocation(prog, "uRing0");
      const uRing1 = gl.getUniformLocation(prog, "uRing1");
      const uRing2 = gl.getUniformLocation(prog, "uRing2");
      const uRing3 = gl.getUniformLocation(prog, "uRing3");
      const uOverlayTint = gl.getUniformLocation(prog, "uOverlayTint");

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pageTex);
      gl.uniform1i(uPageTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, blurTex);
      gl.uniform1i(uBlurTex, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, linesTex);
      gl.uniform1i(uLinesTex, 2);

      const { cx, cy, startRadius, growth } = geom;

      gl.uniform2f(uSize, width, height);
      gl.uniform2f(uCenter, cx, cy);
      gl.uniform1f(uHasSnapshot, hasSnapshot ? 1.0 : 0.0);
      gl.uniform1f(uSweepOnly, mode === "sweep" ? 1.0 : 0.0);

      canvas.style.display = "block";
      if (!hasSnapshot) {
        canvas.style.mixBlendMode = isDarkRef.current ? "screen" : "normal";
      } else {
        canvas.style.mixBlendMode = "";
      }

      const start = performance.now();
      let revealed = false;

      const cleanupGL = () => {
        gl.deleteTexture(pageTex);
        gl.deleteTexture(blurTex);
        gl.deleteTexture(linesTex);
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      };

      const step = (now: number) => {
        if (cancelled) {
          cleanupGL();
          return;
        }
        const t = Math.min(1, (now - start) / HALO_DURATION_MS);
        const radius = haloRadius(t, startRadius, growth);
        const strength = haloStrength(t);

        // Smooth crossfade if user switches dark/light mid-flight
        const targetDark = isDarkRef.current ? 1 : 0;
        darkBlendRef.current += (targetDark - darkBlendRef.current) * 0.14;
        const db = darkBlendRef.current;

        const pal = HALO_PALETTES[palette];
        const r0 = lerpRgb(pal.light[0], pal.dark[0], db);
        const r1 = lerpRgb(pal.light[1], pal.dark[1], db);
        const r2 = lerpRgb(pal.light[2], pal.dark[2], db);
        const r3 = lerpRgb(pal.light[3], pal.dark[3], db);

        gl.uniform1f(uRadius, radius);
        gl.uniform1f(uStrength, strength);
        gl.uniform1f(uIsDark, db);
        gl.uniform3f(uRing0, r0[0], r0[1], r0[2]);
        gl.uniform3f(uRing1, r1[0], r1[1], r1[2]);
        gl.uniform3f(uRing2, r2[0], r2[1], r2[2]);
        gl.uniform3f(uRing3, r3[0], r3[1], r3[2]);

        // Match static backdrop overlay tint for seamless handoff
        gl.uniform4f(
          uOverlayTint,
          lerp(246 / 255, 14 / 255, db),
          lerp(247 / 255, 14 / 255, db),
          lerp(250 / 255, 18 / 255, db),
          lerp(0.46, 0.56, db),
        );

        if (!hasSnapshot) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }

        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // In transparent mode, trigger GPU-composited backdrop blur fade right as the wave sweeps up
        if (!revealed && t > (hasSnapshot ? 0.24 : 0.08)) {
          revealed = true;
          callbacksRef.current.onWaveReveal?.();
        }

        if (t < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          cleanupGL();
          // Reveal static backdrop first, then hide WebGL canvas on the next frame
          callbacksRef.current.onSweepComplete?.();
          window.requestAnimationFrame(() => {
            if (!cancelled) {
              canvas.style.display = "none";
              canvas.style.mixBlendMode = "";
              runningRef.current = false;
              callbacksRef.current.onFallbackWaveProgress?.({ active: false, radius: 0, cx, cy });
            }
          });
        }
      };

      rafId = window.requestAnimationFrame(step);
    })();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (canvas) {
        canvas.style.display = "none";
        canvas.style.mixBlendMode = "";
      }
      runningRef.current = false;
    };
  }, [triggerId, palette, mode]);

  return (
    <canvas
      ref={canvasRef}
      data-ai-overlay-root=""
      aria-hidden="true"
      className={className}
      style={{ display: "none" }}
    />
  );
}
