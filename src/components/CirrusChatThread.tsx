/// <reference lib="es2022.intl" />

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createCirrusThreadMotion, WORD_INTERVAL, WORD_START } from "./cirrusThreadMotion";
import { useLiquidGlass, type GlassSurface } from "@/hooks/useLiquidGlass";
import { createImageBackdrop } from "@/lib/liquidGlass";
import { useTheme } from "next-themes";
import lightWallpaper from "./cirrus-wallpaper-light.svg";
import darkWallpaper from "./cirrus-wallpaper-dark.svg";
import "./CirrusChatThread.css";

type ThreadMessage = {
  streamed?: boolean;
  id: string;
  role: "user" | "assistant";
  text: string;
  before?: ReactNode;
  after?: ReactNode;
  canRegenerate: boolean;
};

type Props = {
  messages: ThreadMessage[];
  pendingReply: boolean;
  pendingContent?: ReactNode;
  busy: boolean;
  empty: ReactNode;
  lang: string;
  t: (zh: string, en: string) => string;
  onAction: (action: "copy" | "regenerate" | "speak" | "delete", id: string) => void;
  /** When true, omits the opaque wallpaper so the blurred page shines directly behind the glass bubbles. */
  transparent?: boolean;
};

/** A reply opening from the typing dots is scaled every frame by the thread motion. */
const glassAtRest = (layer: HTMLElement) => !layer.closest("[data-chat-pressed], [data-chat-menu-open], .cirrus-exit-message") &&
  !layer.closest<HTMLElement>(".cirrus-row")?.style.getPropertyValue("--chat-open");

const THINKING_SIZE = 7;
const THINKING_COUNT = THINKING_SIZE * THINKING_SIZE;
const THINKING_FRAMES = 32;
const THINKING_CYCLE_MS = 1450;

function thinkingDotIntensity(dotIndex: number, frame: number) {
  const x = dotIndex % THINKING_SIZE;
  const y = Math.floor(dotIndex / THINKING_SIZE);
  const d = Math.hypot(x - 3, y - 3);
  const p = frame / THINKING_FRAMES;
  const waveR = -0.35 + p * 4.15;
  const diff = waveR - d;
  const spread = diff < 0 ? 0.34 : 0.7;
  const wave = Math.exp(-((diff / spread) ** 2));
  const edgeFade = d <= 2.4 ? 1 : Math.max(0.25, 1 - (d - 2.4) * 0.42);
  const cycleFade = p > 0.85 ? 1 - (p - 0.85) / 0.15 : 1;
  return Math.max(0, Math.min(1, wave * edgeFade * cycleFade));
}

function thinkingDotStyle(intensity: number, dark: boolean) {
  const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
  const lerpAlpha = (a: number, b: number, t: number) => +(a + (b - a) * t).toFixed(3);
  const rest: [number, number, number, number] = dark ? [245, 158, 11, 0.16] : [180, 100, 24, 0.2];
  const mid: [number, number, number, number] = dark ? [245, 144, 20, 0.96] : [234, 118, 12, 0.96];
  const peak: [number, number, number, number] = [255, 252, 238, 1];
  const [r, g, b, a] = intensity <= 0.6
    ? [0, 1, 2, 3].map((i) => (i === 3 ? lerpAlpha(rest[i], mid[i], intensity / 0.6) : lerp(rest[i], mid[i], intensity / 0.6)))
    : [0, 1, 2, 3].map((i) => (i === 3 ? lerpAlpha(mid[i], peak[i], (intensity - 0.6) / 0.4) : lerp(mid[i], peak[i], (intensity - 0.6) / 0.4)));
  const glow = intensity > 0.45 ? (intensity - 0.45) / 0.55 : 0;
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, ${a})`,
    transform: `scale(${(0.86 + 0.32 * intensity).toFixed(3)})`,
    boxShadow: glow > 0.05
      ? `0 0 ${(6 * glow).toFixed(1)}px rgba(245, 144, 20, ${(0.85 * glow).toFixed(2)}), 0 0 ${(2 * glow).toFixed(1)}px rgba(255, 250, 235, ${(0.9 * glow).toFixed(2)})`
      : "none",
  };
}

const thinkingIntensityFrames = Array.from({ length: THINKING_FRAMES + 1 }, (_, frame) =>
  Array.from({ length: THINKING_COUNT }, (_, dot) => thinkingDotIntensity(dot, frame)),
);

export function ThinkingMatrix({ label, size = "md" }: { label?: string; size?: "sm" | "md" }) {
  const dots = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const elements = Array.from(dots.current?.children ?? []) as HTMLElement[];
    let animations: Animation[] = [];
    const update = () => {
      animations.forEach((animation) => animation.cancel());
      animations = [];
      const dark = document.documentElement.classList.contains("dark");
      elements.forEach((dot, index) => {
        const restStyle = thinkingDotStyle(thinkingIntensityFrames[preference.matches ? 18 : 0][index], dark);
        Object.assign(dot.style, restStyle);
        if (!preference.matches && dot.animate) {
          animations.push(dot.animate(
            thinkingIntensityFrames.map((frame) => thinkingDotStyle(frame[index], dark)),
            { duration: THINKING_CYCLE_MS, iterations: Infinity },
          ));
        }
      });
    };
    update();
    const themeObserver = new MutationObserver(update);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    preference.addEventListener?.("change", update);
    return () => {
      animations.forEach((animation) => animation.cancel());
      themeObserver.disconnect();
      preference.removeEventListener?.("change", update);
    };
  }, []);

  return (
    <div ref={dots} className="cirrus-matrix" data-size={size} aria-hidden={label ? undefined : true} aria-label={label}>
      {Array.from({ length: THINKING_COUNT }, (_, i) => <span key={i} />)}
    </div>
  );
}

function TypingMatrix({ label }: { label: string }) {
  return (
    <div data-chat-row="typing" data-chat-gap="8" role="status" aria-label={label} className="cirrus-row cirrus-typing">
      <div data-glass="" className="cirrus-thinking-pill">
        <ThinkingMatrix />
        <span className="cirrus-thinking-label">{label}</span>
      </div>
    </div>
  );
}

function ReplyText({ text, lang }: { text: string; lang: string }) {
  const pieces = useMemo(() => {
    const segments = typeof Intl.Segmenter === "function"
      ? Array.from(new Intl.Segmenter(lang, { granularity: "word" }).segment(text), ({ segment }) => segment)
      : text.split(/(\s+)/);
    let start = 0;
    let word = 0;
    return segments.map((segment) => {
      const key = start;
      start += segment.length;
      return { segment, key, delay: segment.trim() ? WORD_START + WORD_INTERVAL * word++ : null };
    });
  }, [text, lang]);

  return <span className="cirrus-reply-text">
    <span className="sr-only">{text}</span>
    <span aria-hidden="true">{pieces.map(({ segment, key, delay }) => delay === null ? segment : (
      <span key={key} className="cirrus-word" style={{ "--chat-word-delay": `${delay}ms` } as CSSProperties}>{segment}</span>
    ))}</span>
  </span>;
}

export function CirrusChatThread({ messages, pendingReply, pendingContent, busy, empty, lang, t, onAction, transparent = false }: Props) {
  const shell = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const motion = useRef<ReturnType<typeof createCirrusThreadMotion> | undefined>(undefined);
  const [active, setActive] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const press = useRef<{ pointer: number; x: number; y: number; timer: number; bubble: HTMLElement } | undefined>(undefined);
  const sky = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const wallpaper = resolvedTheme === "dark" ? darkWallpaper : lightWallpaper;
  const backdrop = useMemo(() => createImageBackdrop(() => sky.current, wallpaper), [wallpaper]);
  const surfaces = useMemo<GlassSurface[]>(() => [
    { selector: "[data-chat-row] > .cirrus-bubble", layer: ".cirrus-glass", lens: !transparent },
    { selector: "[data-chat-row='stream'] > [data-glass], [data-chat-row='typing'] > [data-glass]" },
    { selector: ".cirrus-menu" },
    { selector: ".cirrus-example", group: "chat-examples" },
  ], [transparent]);
  useLiquidGlass(shell, { backdrop, surfaces, settled: glassAtRest });

  const cancelPress = () => {
    if (!press.current) return;
    window.clearTimeout(press.current.timer);
    press.current.bubble.removeAttribute("data-chat-pressed");
    press.current = undefined;
  };

  const openMenu = (id: string, anchor: HTMLElement) => {
    cancelPress();
    window.clearTimeout(closeTimer.current);
    setClosing(false);
    setActive({ id, anchor });
  };

  const closeMenu = useCallback((restoreFocus = false) => {
    if (!active || closing) return;
    if (restoreFocus) active.anchor.focus({ preventScroll: true });
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setActive(null);
      setClosing(false);
    }, 180);
  }, [active, closing]);

  useLayoutEffect(() => {
    motion.current = createCirrusThreadMotion(viewport.current!, track.current!);
    return () => motion.current?.dispose();
  }, []);

  useLayoutEffect(() => { motion.current?.update(); });

  useLayoutEffect(() => {
    const popup = menu.current;
    const bounds = shell.current?.getBoundingClientRect();
    if (!active || closing || !popup || !bounds) return;
    const anchor = active.anchor.getBoundingClientRect();
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    const mine = active.anchor.dataset.chatSender === "user";
    const left = (mine ? anchor.right - width : anchor.left) - bounds.left;
    const below = anchor.bottom - bounds.top + 6;
    const top = below + height <= bounds.height ? below : anchor.top - bounds.top - height - 6;
    popup.style.left = `${Math.max(8, Math.min(left, bounds.width - width - 8))}px`;
    popup.style.top = `${Math.max(5, Math.min(top, bounds.height - height - 5))}px`;
    popup.querySelector("button")?.focus({ preventScroll: true });
  }, [active, closing]);

  useEffect(() => {
    if (!active || closing) return;
    const dismissOutside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && !active.anchor.contains(event.target)) {
        closeMenu();
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    };
    const scroll = viewport.current;
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("keydown", dismissOnEscape, true);
    const dismissOnScroll = () => closeMenu();
    scroll?.addEventListener("scroll", dismissOnScroll);
    window.addEventListener("resize", dismissOnScroll);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("keydown", dismissOnEscape, true);
      scroll?.removeEventListener("scroll", dismissOnScroll);
      window.removeEventListener("resize", dismissOnScroll);
    };
  }, [active, closing, closeMenu]);

  useEffect(() => () => {
    cancelPress();
    window.clearTimeout(closeTimer.current);
  }, []);

  const startPress = (event: PointerEvent<HTMLDivElement>, id: string) => {
    if (!event.isPrimary || event.button !== 0 ||
        (event.target instanceof Element && event.target.closest("button, a"))) return;
    cancelPress();
    const bubble = event.currentTarget;
    bubble.dataset.chatPressed = "";
    press.current = {
      pointer: event.pointerId, x: event.clientX, y: event.clientY, bubble,
      timer: window.setTimeout(() => openMenu(id, bubble), 450),
    };
  };

  const movePress = (event: PointerEvent<HTMLDivElement>) => {
    const current = press.current;
    if (current?.pointer === event.pointerId && Math.hypot(event.clientX - current.x, event.clientY - current.y) > 8) {
      cancelPress();
    }
  };

  const selected = messages.find(({ id }) => id === active?.id);
  const activeId = closing ? undefined : selected?.id;
  const action = (name: Parameters<Props["onAction"]>[0]) => {
    if (!selected) return;
    closeMenu(name !== "delete");
    if (name === "delete") {
      motion.current?.remove(selected.id);
      (active?.anchor.parentElement?.nextElementSibling?.querySelector<HTMLElement>(".cirrus-bubble") ??
        active?.anchor.parentElement?.previousElementSibling?.querySelector<HTMLElement>(".cirrus-bubble") ??
        viewport.current)?.focus({ preventScroll: true });
    }
    onAction(name, selected.id);
  };

  return (
    <div ref={shell} className="cirrus-thread" data-transparent={transparent ? "true" : undefined} data-chat-menu-open={activeId ? "" : undefined}>
      {!transparent && (
        <div ref={sky} className="cirrus-sky" aria-hidden="true"
          style={{ "--cirrus-wallpaper": `url("${wallpaper}")` } as CSSProperties} />
      )}
      <div ref={viewport} className="cirrus-scroll" tabIndex={-1}>
        {!messages.length && !pendingReply && <div className="cirrus-empty">{empty}</div>}
        <div ref={track} className="cirrus-track">
          {messages.map((message, index) => {
            const joinsAbove = messages[index - 1]?.role === message.role;
            const joinsBelow = messages[index + 1]?.role === message.role;
            const group = joinsAbove ? (joinsBelow ? "middle" : "last") : (joinsBelow ? "first" : "single");
            const expanded = activeId === message.id;
            return (
              <div className="cirrus-row" key={message.id} data-chat-row={message.id} data-search-id={message.id} data-chat-role={message.role}
                data-chat-gap={index === 0 ? 0 : joinsAbove ? 2 : 8} data-chat-active={expanded ? "" : undefined}>
                <div
                  className="cirrus-bubble"
                  data-chat-sender={message.role}
                  data-chat-group={group}
                  tabIndex={0}
                  role="group"
                  aria-keyshortcuts="Enter Space Shift+F10"
                  aria-expanded={expanded}
                  onPointerDown={(event) => startPress(event, message.id)}
                  onPointerMove={movePress}
                  onPointerUp={cancelPress}
                  onPointerCancel={cancelPress}
                  onPointerLeave={cancelPress}
                  onContextMenu={(event) => {
                    if (event.target instanceof Element && event.target.closest("button, a")) return;
                    event.preventDefault();
                    openMenu(message.id, event.currentTarget);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " " || event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                      event.preventDefault();
                      openMenu(message.id, event.currentTarget);
                    }
                  }}
                >
                  <div className="cirrus-glass" aria-hidden="true" />
                  <div className="cirrus-bubble-clip">
                    <div className="cirrus-bubble-content">
                      {message.before}
                      {message.role === "assistant" && !message.streamed ? <ReplyText key={message.text} text={message.text} lang={lang} /> : message.text}
                      {message.after}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {pendingReply && (pendingContent ? <div data-chat-row="stream" data-chat-gap="8" className="cirrus-row">{pendingContent}</div> : <TypingMatrix label={t("AI 正在回复", "AI is typing")} />)}
        </div>
      </div>
      {active && (
        <div ref={menu} className="cirrus-menu" role="group" aria-label={t("消息操作", "Message actions")} data-restore-dialog-focus
          aria-hidden={closing ? true : undefined} data-chat-closing={closing ? "" : undefined}>
          <button type="button" onClick={() => action("copy")} disabled={closing || !selected?.text}>{t("复制", "Copy")}</button>
          <button type="button" onClick={() => action("regenerate")} disabled={closing || busy || !selected?.canRegenerate}>{t("重新生成", "Regenerate")}</button>
          <button type="button" onClick={() => action("speak")} disabled={closing || !selected?.text}>{t("朗读", "Read aloud")}</button>
          <button type="button" onClick={() => action("delete")} disabled={closing || busy}>{t("删除", "Delete")}</button>
        </div>
      )}
    </div>
  );
}
