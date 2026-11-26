/// <reference lib="es2022.intl" />

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createCirrusThreadMotion, WORD_INTERVAL, WORD_START } from "./cirrusThreadMotion";
import "./CirrusChatThread.css";

type ThreadMessage = {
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
  busy: boolean;
  empty: ReactNode;
  lang: string;
  t: (zh: string, en: string) => string;
  onAction: (action: "copy" | "regenerate" | "speak" | "delete", id: string) => void;
};

const DOT_COUNT = 36;
const HEAT_FRAMES = 24;
const heatFrames = Array.from({ length: HEAT_FRAMES + 1 }, (_, frame) => {
  const time = 2.2 * frame / HEAT_FRAMES;
  return Array.from({ length: DOT_COUNT }, (_, dot) => {
    const x = dot % 6;
    const y = Math.floor(dot / 6);
    let heat = 0;
    for (let shutter = 0; shutter < 3; shutter++) {
      for (let sample = 0; sample <= 12; sample++) {
        const age = sample / 12;
        const phase = 2 * Math.PI * (time - age + (shutter - 1) / 60) / 2.2;
        const dx = x - (2.5 + 1.6 * Math.cos(phase));
        const dy = y - (2.5 + 1.6 * Math.sin(phase));
        const spread = 0.45 + 1.25 * age;
        heat += Math.exp(-(dx * dx + dy * dy) / (2 * spread ** 2)) * Math.exp(-4 * age);
      }
    }
    return 0.22 + 0.78 * (1 - Math.exp(-heat / 4));
  });
});

function TypingMatrix({ label }: { label: string }) {
  const dots = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const elements = Array.from(dots.current?.children ?? []) as HTMLElement[];
    let animations: Animation[] = [];
    const update = () => {
      animations.forEach((animation) => animation.cancel());
      animations = [];
      elements.forEach((dot, index) => {
        dot.style.opacity = String(heatFrames[0][index]);
        if (!preference.matches && dot.animate) {
          animations.push(dot.animate(heatFrames.map((frame) => ({ opacity: frame[index] })), {
            duration: 2200, iterations: Infinity,
          }));
        }
      });
    };
    update();
    preference.addEventListener?.("change", update);
    return () => {
      animations.forEach((animation) => animation.cancel());
      preference.removeEventListener?.("change", update);
    };
  }, []);

  return (
    <div data-chat-row="typing" data-chat-gap="8" role="status" aria-label={label} className="cirrus-row cirrus-typing">
      <div ref={dots} className="cirrus-matrix" aria-hidden="true">
        {Array.from({ length: DOT_COUNT }, (_, i) => <span key={i} />)}
      </div>
      <span className="sr-only">{label}</span>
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

export function CirrusChatThread({ messages, pendingReply, busy, empty, lang, t, onAction }: Props) {
  const shell = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const motion = useRef<ReturnType<typeof createCirrusThreadMotion> | undefined>(undefined);
  const [active, setActive] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const press = useRef<{ pointer: number; x: number; y: number; timer: number; bubble: HTMLElement } | undefined>(undefined);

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
    <div ref={shell} className="cirrus-thread" data-chat-menu-open={activeId ? "" : undefined}>
      <div className="cirrus-sky" aria-hidden="true" />
      <div ref={viewport} className="cirrus-scroll" tabIndex={-1}>
        {!messages.length && !pendingReply && <div className="cirrus-empty">{empty}</div>}
        <div ref={track} className="cirrus-track">
          {messages.map((message, index) => {
            const joinsAbove = messages[index - 1]?.role === message.role;
            const joinsBelow = messages[index + 1]?.role === message.role;
            const group = joinsAbove ? (joinsBelow ? "middle" : "last") : (joinsBelow ? "first" : "single");
            const expanded = activeId === message.id;
            return (
              <div className="cirrus-row" key={message.id} data-chat-row={message.id} data-chat-role={message.role}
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
                      {message.role === "assistant" ? <ReplyText key={message.text} text={message.text} lang={lang} /> : message.text}
                      {message.after}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {pendingReply && <TypingMatrix label={t("AI 正在回复", "AI is typing")} />}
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
