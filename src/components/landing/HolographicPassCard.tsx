import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useTheme } from "next-themes";
import { Bot, CalendarPlus, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { prefersReducedMotionNow } from "@/lib/continuity";
import "@/styles/holographic-card.css";

export type HoloFinish = "pearl" | "prism" | "chrome";

const FINISH_META: Record<HoloFinish, { zh: string; en: string; edge: string; glowHue: number }> = {
  pearl: { zh: "珠光白", en: "Pearl", edge: "rgb(230 226 242)", glowHue: 300 },
  prism: { zh: "深海棱镜", en: "Prism", edge: "rgb(26 42 138)", glowHue: 228 },
  chrome: { zh: "镜面铬银", en: "Chrome", edge: "rgb(180 184 194)", glowHue: 200 },
};

const EDGE_SLICES = Array.from({ length: 10 }, (_, idx) => -4.5 + idx * 1.0);

export function HolographicPassCard() {
  const { t } = useLang();
  const { resolvedTheme } = useTheme();
  const defaultFinish: HoloFinish = resolvedTheme === "dark" ? "prism" : "pearl";
  const [userFinish, setUserFinish] = useState<HoloFinish | null>(null);
  const activeFinish = userFinish ?? defaultFinish;

  const [flipped, setFlipped] = useState(false);
  const [turning, setTurning] = useState(false);
  const [reducedStaticFlip, setReducedStaticFlip] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HTMLButtonElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const frontFaceRef = useRef<HTMLDivElement>(null);
  const backFaceRef = useRef<HTMLDivElement>(null);
  const frontGlareRef = useRef<HTMLDivElement>(null);
  const backGlareRef = useRef<HTMLDivElement>(null);

  // Depth layers inside front artwork window: d in px (+ behind, - in front)
  const backdropLayerRef = useRef<HTMLDivElement>(null); // d = 90
  const dialLayerRef = useRef<HTMLDivElement>(null); // d = 54
  const logoShadowLayerRef = useRef<HTMLDivElement>(null); // d = 34 (projected depth shadow behind logo)
  const dashRingLayerRef = useRef<HTMLDivElement>(null); // d = 16
  const logoLayerRef = useRef<HTMLDivElement>(null); // d = -14 (main V-Life logo floating forward)
  const fgGlintLayerRef = useRef<HTMLDivElement>(null); // d = -26 (foreground specular motes)
  const dialSvgRef = useRef<SVGSVGElement>(null);
  const dashSvgRef = useRef<SVGSVGElement>(null);
  const logoImgRef = useRef<HTMLImageElement>(null);

  const pointerRef = useRef<{ active: boolean; fx: number; fy: number }>({
    active: false,
    fx: 0.34,
    fy: 0.22,
  });
  const flipTargetRef = useRef(0);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    flipTargetRef.current = flipped ? 180 : 0;
    if (prefersReducedMotionNow()) {
      setReducedStaticFlip(flipped);
      setTurning(false);
    } else {
      setReducedStaticFlip(false);
      setTurning(true);
      wakeLoopRef.current?.();
    }
  }, [flipped]);

  useEffect(() => {
    const stage = stageRef.current;
    const rig = rigRef.current;
    if (!stage || !rig || typeof window === "undefined") return;

    let visible = true;
    let rafId = 0;
    let lastTime = performance.now();

    // Spring state variables (Standard preset)
    let rotX = 0;
    let rotY = 0;
    let velX = 0;
    let velY = 0;

    let lx = 34;
    let ly = 22;
    let vlx = 0;
    let vly = 0;

    let hoverOn = 0;
    let turnDeg = flipTargetRef.current;
    let velTurn = 0;

    let logoRoll = 0;
    let velLogoRoll = 0;
    let dialAngle = 0;
    let dashAngle = 0;
    let wasTurning = false;
    let lastWritten = "";

    const startLoop = () => {
      if (!rafId && visible) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    wakeLoopRef.current = startLoop;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (!visible) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now / 1000;
      const reduced = prefersReducedMotionNow();
      const ptr = pointerRef.current;

      if (reduced) {
        // Reduced motion: no tilt, no sway, no spring flip; light still follows pointer
        const targetLx = ptr.active ? ptr.fx * 100 : 34;
        const targetLy = ptr.active ? ptr.fy * 100 : 22;
        lx += (targetLx - lx) * Math.min(1, dt * 10);
        ly += (targetLy - ly) * Math.min(1, dt * 10);
        hoverOn += ((ptr.active ? 0.7 : 0) - hoverOn) * (1 - Math.exp(-7 * dt));

        const front = frontFaceRef.current;
        const back = backFaceRef.current;
        if (front) {
          front.style.setProperty("--lx", `${lx.toFixed(1)}%`);
          front.style.setProperty("--ly", `${ly.toFixed(1)}%`);
          front.style.setProperty("--on", hoverOn.toFixed(3));
        }
        if (back) {
          back.style.setProperty("--lx", `${(100 - lx).toFixed(1)}%`);
          back.style.setProperty("--ly", `${ly.toFixed(1)}%`);
          back.style.setProperty("--on", hoverOn.toFixed(3));
        }
        if (ptr.active) startLoop();
        return;
      }

      // 1. Target tilt & idle sway (Section 1 Standard: 12deg, spring 140 / 15)
      let targetRotX: number;
      let targetRotY: number;
      let targetLx: number;
      let targetLy: number;

      if (ptr.active) {
        const nx = ptr.fx * 2 - 1;
        const ny = ptr.fy * 2 - 1;
        targetRotY = nx * 12;
        targetRotX = -ny * 12;
        targetLx = ptr.fx * 100;
        targetLy = ptr.fy * 100;
      } else {
        targetRotX = 2.2 * Math.sin(0.9 * tSec + 0.6) + 0.8 * Math.sin(2.3 * tSec);
        targetRotY = 3.2 * Math.sin(0.7 * tSec) + 0.9 * Math.sin(1.9 * tSec + 1.2);
        targetLx = 34 + targetRotY * 3;
        targetLy = 22 - targetRotX * 3;
      }

      const ax = 140 * (targetRotX - rotX) - 15 * velX;
      const ay = 140 * (targetRotY - rotY) - 15 * velY;
      velX += ax * dt;
      velY += ay * dt;
      rotX += velX * dt;
      rotY += velY * dt;

      // Light spring without overshoot: stiffness 160, damping 2*sqrt(160) ≈ 25.298
      const alx = 160 * (targetLx - lx) - 25.298 * vlx;
      const aly = 160 * (targetLy - ly) - 25.298 * vly;
      vlx += alx * dt;
      vly += aly * dt;
      lx = Math.max(0, Math.min(100, lx + vlx * dt));
      ly = Math.max(0, Math.min(100, ly + vly * dt));

      // Hover strength `on`: 1 - exp(-7 * dt)
      const targetOn = ptr.active ? 1 : 0;
      hoverOn += (targetOn - hoverOn) * (1 - Math.exp(-7 * dt));

      // Flip spring: stiffness 70, damping 11
      const targetTurn = flipTargetRef.current;
      const aTurn = 70 * (targetTurn - turnDeg) - 11 * velTurn;
      velTurn += aTurn * dt;
      turnDeg += velTurn * dt;

      const isCurrentlyTurning = Math.abs(targetTurn - turnDeg) > 0.6 || Math.abs(velTurn) > 1.5;
      if (isCurrentlyTurning !== wasTurning) {
        wasTurning = isCurrentlyTurning;
        setTurning(isCurrentlyTurning);
      }

      const turnRad = (turnDeg * Math.PI) / 180;
      const liftZ = Math.abs(Math.sin(turnRad)) * 40;

      // Subtle logo micro-roll spring + slow orbital ring rotations
      const desiredRoll = ptr.active
        ? (ptr.fx - 0.5) * 9
        : 2.4 * Math.sin(0.75 * tSec) + 0.9 * Math.sin(1.9 * tSec);
      const aRoll = 60 * (desiredRoll - logoRoll) - 8.5 * velLogoRoll;
      velLogoRoll += aRoll * dt;
      logoRoll += velLogoRoll * dt;

      dialAngle = (dialAngle + 7 * dt) % 360;
      dashAngle = (dashAngle - 14 * dt) % 360;

      const sig = `${rotX.toFixed(2)}|${rotY.toFixed(2)}|${turnDeg.toFixed(2)}|${lx.toFixed(1)}|${ly.toFixed(1)}|${hoverOn.toFixed(3)}|${logoRoll.toFixed(2)}`;
      if (sig !== lastWritten) {
        lastWritten = sig;

        rig.style.transform = `translate3d(0, 0, ${liftZ.toFixed(1)}px) rotateX(${rotX.toFixed(2)}deg) rotateY(${(rotY + turnDeg).toFixed(2)}deg)`;

        // Ground shadow slides away from lifted side & narrows at edge-on
        if (shadowRef.current) {
          const edgeFactor = Math.abs(Math.sin(turnRad));
          const sx = (-rotY * 1.8).toFixed(1);
          const sy = (rotX * 1.2 + edgeFactor * 14).toFixed(1);
          const scaleX = (1 - edgeFactor * 0.45).toFixed(3);
          shadowRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0) scaleX(${scaleX})`;
        }

        if (glowRef.current) {
          const glowOpacity = (0.04 + 0.12 * hoverOn) / 0.3;
          glowRef.current.style.opacity = glowOpacity.toFixed(3);
        }

        const sealAngle = (Math.atan2(ly - 50, lx - 50) * 180) / Math.PI * 1.5 + rotY * 6;
        const frontVisible = Math.cos(((rotY + turnDeg) * Math.PI) / 180) >= -0.05;
        const backVisible = Math.cos(((rotY + turnDeg) * Math.PI) / 180) <= 0.05;

        if (frontFaceRef.current && frontVisible) {
          frontFaceRef.current.style.setProperty("--lx", `${lx.toFixed(1)}%`);
          frontFaceRef.current.style.setProperty("--ly", `${ly.toFixed(1)}%`);
          frontFaceRef.current.style.setProperty("--on", hoverOn.toFixed(3));
          frontFaceRef.current.style.setProperty("--seal-angle", `${sealAngle.toFixed(1)}deg`);
        }
        if (frontGlareRef.current && frontVisible) {
          frontGlareRef.current.style.transform = `translate3d(${((lx - 50) * 0.5).toFixed(2)}%, ${((ly - 50) * 0.5).toFixed(2)}%, 0)`;
        }

        const mirrorLx = 100 - lx;
        if (backFaceRef.current && backVisible) {
          backFaceRef.current.style.setProperty("--lx", `${mirrorLx.toFixed(1)}%`);
          backFaceRef.current.style.setProperty("--ly", `${ly.toFixed(1)}%`);
          backFaceRef.current.style.setProperty("--on", hoverOn.toFixed(3));
          backFaceRef.current.style.setProperty("--seal-angle", `${(-sealAngle).toFixed(1)}deg`);
        }
        if (backGlareRef.current && backVisible) {
          backGlareRef.current.style.transform = `translate3d(${((mirrorLx - 50) * 0.5).toFixed(2)}%, ${((ly - 50) * 0.5).toFixed(2)}%, 0)`;
        }

        // Parallax artwork depth layers: x = -d * sin(rotateY + turn), y = d * sin(rotateX)
        if (frontVisible) {
          const sinRY = Math.sin(((rotY + turnDeg) * Math.PI) / 180);
          const sinRX = Math.sin((rotX * Math.PI) / 180);
          const applyDepth = (el: HTMLElement | null, d: number) => {
            if (!el) return;
            el.style.transform = `translate3d(${(-d * sinRY).toFixed(2)}px, ${(d * sinRX).toFixed(2)}px, 0)`;
          };
          applyDepth(backdropLayerRef.current, 90);
          applyDepth(dialLayerRef.current, 54);
          applyDepth(logoShadowLayerRef.current, 34);
          applyDepth(dashRingLayerRef.current, 16);
          applyDepth(logoLayerRef.current, -14);
          applyDepth(fgGlintLayerRef.current, -26);

          if (dialSvgRef.current) dialSvgRef.current.style.transform = `rotate(${dialAngle.toFixed(1)}deg)`;
          if (dashSvgRef.current) dashSvgRef.current.style.transform = `rotate(${dashAngle.toFixed(1)}deg)`;
          if (logoImgRef.current) logoImgRef.current.style.transform = `rotate(${logoRoll.toFixed(2)}deg)`;
        }
      }

      startLoop();
    };

    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) startLoop();
        else stopLoop();
      },
      { threshold: 0.02 },
    );
    observer.observe(stage);
    startLoop();

    return () => {
      wakeLoopRef.current = null;
      observer.disconnect();
      stopLoop();
    };
  }, []);

  const updatePointer = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const fx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const fy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    pointerRef.current = { active: true, fx, fy };
    wakeLoopRef.current?.();
  };

  const clearPointer = () => {
    pointerRef.current = { ...pointerRef.current, active: false };
    wakeLoopRef.current?.();
  };

  const handleFlip = () => {
    setFlipped((prev) => !prev);
  };

  const meta = FINISH_META[activeFinish];

  return (
    <div
      ref={stageRef}
      className="holo-stage"
      style={
        {
          "--holo-edge-color": meta.edge,
          "--holo-glow-hue": meta.glowHue,
        } as CSSProperties
      }
    >
      <div ref={glowRef} className="holo-ambient-glow" aria-hidden="true" />
      <div ref={shadowRef} className="holo-ground-shadow" aria-hidden="true" />

      <button
        ref={rigRef}
        type="button"
        onClick={handleFlip}
        onPointerEnter={updatePointer}
        onPointerMove={updatePointer}
        onPointerLeave={clearPointer}
        onPointerCancel={clearPointer}
        aria-pressed={flipped}
        aria-label={t(
          flipped
            ? "V-Life 个人通行证背面（Agent 与数据主权），点击翻回正面"
            : "V-Life 个人通行证正面，移动指针查看全息折射，点击翻转查看 Agent 与数据连接背面",
          flipped
            ? "V-Life Pass back (Agent & Data Sovereignty), click to flip to front"
            : "V-Life Pass front, move pointer for holographic tilt, click to flip for Agent & backup details",
        )}
        className="holo-card-rig"
      >
        {/* 10-layer physical edge stack — drawn only while turning */}
        {turning && (
          <div className="holo-edge-stack" aria-hidden="true">
            {EDGE_SLICES.map((z) => (
              <div
                key={z}
                className="holo-edge-slice"
                style={{ transform: `translateZ(${z.toFixed(1)}px)` }}
              />
            ))}
          </div>
        )}

        {/* FRONT FACE */}
        <div
          ref={frontFaceRef}
          data-finish={activeFinish}
          className="holo-face holo-face-front"
          style={reducedStaticFlip ? { opacity: 0, pointerEvents: "none" } : undefined}
        >
          <div className="holo-foil" aria-hidden="true" />

          <div className="holo-print">
            {/* Top Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/v-life-icon.png"
                  alt=""
                  width={30}
                  height={30}
                  className="h-[30px] w-[30px] rounded-lg object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="holo-engraved font-display text-[15px] font-semibold leading-tight tracking-tight">
                    V-Life Pass
                  </div>
                  <div className="text-[11px] leading-tight" style={{ color: "var(--holo-ink-muted)" }}>
                    {t("今天 · 生活 · 成长", "Today · Life · Growth")}
                  </div>
                </div>
              </div>
              <span
                className="font-mono-data text-[11px] px-2.5 py-1 rounded-full shrink-0"
                style={{
                  background: "var(--holo-chip-bg)",
                  border: "1px solid var(--holo-hairline)",
                }}
              >
                {t(meta.zh, meta.en)}
              </span>
            </div>

            {/* Multi-Layer Parallax V-Life Logo Optical Window */}
            <div className="holo-art-window" aria-hidden="true">
              <div ref={backdropLayerRef} className="holo-depth-backdrop" />

              {/* Layer 1: Outer Orbital Tick Ring (d = 54px, 7 deg/s) */}
              <div ref={dialLayerRef} className="holo-depth-layer">
                <svg ref={dialSvgRef} width="204" height="204" viewBox="0 0 204 204" className="opacity-65">
                  <circle cx="102" cy="102" r="92" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" />
                  {Array.from({ length: 24 }, (_, i) => {
                    const a = (i * 15 * Math.PI) / 180;
                    const r1 = i % 6 === 0 ? 82 : 87;
                    const r2 = 92;
                    return (
                      <line
                        key={i}
                        x1={102 + Math.cos(a) * r1}
                        y1={102 + Math.sin(a) * r1}
                        x2={102 + Math.cos(a) * r2}
                        y2={102 + Math.sin(a) * r2}
                        stroke="currentColor"
                        strokeOpacity={i % 6 === 0 ? "0.52" : "0.22"}
                        strokeWidth={i % 6 === 0 ? "1.5" : "1"}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Layer 2: Deep Projected Logo Shadow & Aura Plane (d = 34px behind) */}
              <div ref={logoShadowLayerRef} className="holo-depth-layer">
                <img
                  src="/v-life-logo.webp"
                  alt=""
                  width={150}
                  height={150}
                  className="holo-logo-depth-shadow"
                />
              </div>

              {/* Layer 3: Counter-Rotating Dashed Orbit + 4 Domain Nodes (d = 16px behind) */}
              <div ref={dashRingLayerRef} className="holo-depth-layer">
                <svg ref={dashSvgRef} width="164" height="164" viewBox="0 0 164 164" className="opacity-80">
                  <circle
                    cx="82"
                    cy="82"
                    r="68"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.34"
                    strokeWidth="1.2"
                    strokeDasharray="4 6"
                  />
                  <circle cx="82" cy="14" r="3" fill="rgb(59 130 246)" />
                  <circle cx="150" cy="82" r="2.6" fill="rgb(52 211 153)" />
                  <circle cx="82" cy="150" r="2.6" fill="rgb(251 146 60)" />
                  <circle cx="14" cy="82" r="2.6" fill="rgb(167 139 250)" />
                </svg>
              </div>

              {/* Layer 4: Main Floating V-Life Logo (d = -14px in front of print plane) */}
              <div ref={logoLayerRef} className="holo-depth-layer">
                <img
                  ref={logoImgRef}
                  src="/v-life-logo.webp"
                  alt=""
                  width={154}
                  height={154}
                  className="holo-logo-hero"
                />
              </div>

              {/* Layer 5: Foreground Specular Glint Motes (d = -26px nearest to viewer) */}
              <div ref={fgGlintLayerRef} className="holo-depth-layer">
                <svg width="210" height="190" viewBox="0 0 210 190" className="opacity-85">
                  <path d="M36 42 L38.5 34 L41 42 L49 44.5 L41 47 L38.5 55 L36 47 L28 44.5 Z" fill="rgb(255 255 255 / 0.85)" />
                  <path d="M174 132 L175.8 126 L177.6 132 L183.6 133.8 L177.6 135.6 L175.8 141.6 L174 135.6 L168 133.8 Z" fill="rgb(191 219 254 / 0.9)" />
                  <circle cx="168" cy="48" r="2.4" fill="rgb(255 255 255 / 0.72)" />
                  <circle cx="44" cy="144" r="2" fill="rgb(147 197 253 / 0.78)" />
                </svg>
              </div>

              {/* Corner Surface Captions (d = 0, fixed to print surface) */}
              <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] font-mono-data">
                <span style={{ color: "var(--holo-ink-muted)" }}>00:00 → 24:00</span>
                <span style={{ color: "var(--holo-ink-muted)" }}>16+8 · 4D VIEW</span>
              </div>
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] font-mono-data">
                <span>CNY · USD · JPY</span>
                <span style={{ color: "var(--holo-ink-muted)" }}>{t("点击翻面 ↻", "Flip ↻")}</span>
              </div>
            </div>

            {/* Bottom Print + 44px Hologram Seal */}
            <div className="flex items-end justify-between gap-3 pt-1">
              <div className="space-y-1.5 min-w-0">
                <div className="holo-engraved font-display text-[17px] font-bold tracking-tight leading-snug">
                  {t("一套节拍，管好日常", "One rhythm for daily life")}
                </div>
                <div className="text-[12px] leading-relaxed" style={{ color: "var(--holo-ink-muted)" }}>
                  {t(
                    "日程 · 待办 · 记账 · 热量 · 库存 · 看板 · 公式笔记",
                    "Schedule · Tasks · Finance · kcal · Pantry · Kanban · Notes",
                  )}
                </div>
              </div>
              <div className="holo-seal" aria-hidden="true" />
            </div>
          </div>

          <div ref={frontGlareRef} className="holo-glare" aria-hidden="true" />
          <div className="holo-rim" aria-hidden="true" />
        </div>

        {/* BACK FACE (Agent & Data Sovereignty Pass) */}
        <div
          ref={backFaceRef}
          data-finish={activeFinish}
          className="holo-face holo-face-back"
          style={reducedStaticFlip ? { opacity: 1 } : undefined}
        >
          <div className="holo-foil" aria-hidden="true" />

          <div className="holo-print">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-data text-[11px] tracking-tight" style={{ color: "var(--holo-ink-muted)" }}>
                AGENT & DATA SOVEREIGNTY
              </span>
              <span
                className="font-mono-data text-[11px] px-2.5 py-0.5 rounded-full"
                style={{
                  background: "var(--holo-chip-bg)",
                  border: "1px solid var(--holo-hairline)",
                }}
              >
                {t("背面 · 点击翻回", "Back · Tap to flip")}
              </span>
            </div>

            <div className="my-3 space-y-2.5">
              <div
                className="rounded-xl p-3 flex items-start gap-2.5"
                style={{ background: "var(--holo-chip-bg)", border: "1px solid var(--holo-hairline)" }}
              >
                <KeyRound className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">
                    {t("外部 Agent 与 OAuth 接入", "External Agent & OAuth Access")}
                  </div>
                  <div className="text-[11.5px] leading-relaxed mt-0.5" style={{ color: "var(--holo-ink-muted)" }}>
                    {t("支持可过期或永久 API Key，安全授权外部 AI 读写工作台。", "Scoped expiring or permanent API keys for external AI tools.")}
                  </div>
                </div>
              </div>

              <div
                className="rounded-xl p-3 flex items-start gap-2.5"
                style={{ background: "var(--holo-chip-bg)", border: "1px solid var(--holo-hairline)" }}
              >
                <Bot className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">
                    {t("双模型分流 · 支持自备 Key", "Dual-Model Routing · BYOK")}
                  </div>
                  <div className="text-[11.5px] leading-relaxed mt-0.5" style={{ color: "var(--holo-ink-muted)" }}>
                    {t("文本走 DeepSeek，识图自动切 Gemini；托管会员与自有 Key 独立运行。", "DeepSeek for text, Gemini for vision; hosted or your own keys.")}
                  </div>
                </div>
              </div>

              <div
                className="rounded-xl p-3 flex items-start gap-2.5"
                style={{ background: "var(--holo-chip-bg)", border: "1px solid var(--holo-hairline)" }}
              >
                <CalendarPlus className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">
                    {t("苹果日历订阅与断点续传备份", "Apple Calendar & Resumable Backup")}
                  </div>
                  <div className="text-[11.5px] leading-relaxed mt-0.5" style={{ color: "var(--holo-ink-muted)" }}>
                    {t("webcal:// 最短 5 分钟同步；全量 JSON 导入导出可中断续传。", "5-min webcal:// sync and interruptible full JSON export/import.")}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-1.5 text-[12px] font-medium">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{t("确认模式 / 直接模式随时切换", "Confirm or Direct AI mode")}</span>
              </div>
              <div className="holo-seal" aria-hidden="true" />
            </div>
          </div>

          <div ref={backGlareRef} className="holo-glare" aria-hidden="true" />
          <div className="holo-rim" aria-hidden="true" />
        </div>
      </button>

      {/* Quiet Finish Switcher + Flip Trigger below the card */}
      <div className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-2">
        {(["pearl", "prism", "chrome"] as const).map((finish) => {
          const selected = activeFinish === finish;
          return (
            <button
              key={finish}
              type="button"
              onClick={() => setUserFinish(finish)}
              aria-pressed={selected}
              className={`min-h-9 px-3.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                selected
                  ? "bg-white text-slate-950 shadow-sm"
                  : "bg-white/12 text-white/80 hover:bg-white/20 hover:text-white border border-white/15"
              }`}
            >
              {t(FINISH_META[finish].zh, FINISH_META[finish].en)}
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleFlip}
          className="min-h-9 px-3.5 rounded-full text-[12px] font-medium bg-white/12 text-white/85 hover:bg-white/20 hover:text-white border border-white/15 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{flipped ? t("翻回正面", "Show Front") : t("翻看背面", "Flip Card")}</span>
        </button>
      </div>

      {/* Live region announcing face switch for screen readers */}
      <span className="sr-only" aria-live="polite">
        {flipped
          ? t("已翻到背面：外部 Agent 接入、双模型分流与断点续传备份说明", "Showing card back: Agent access, dual-model routing, and resumable backup")
          : t("已翻到正面：V-Life 个人工作台通行证", "Showing card front: V-Life Personal Pass")}
      </span>
    </div>
  );
}
export default HolographicPassCard;
