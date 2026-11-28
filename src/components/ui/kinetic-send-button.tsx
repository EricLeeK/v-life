import * as React from "react";
import { cn } from "@/lib/utils";
import "./kinetic-send-button.css";

export type KineticSendState = "empty" | "ready" | "sending" | "done";

export interface KineticSendButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** Whether the send dispatch itself is still in flight (not waiting for AI reply). */
  loading?: boolean;
  /** Incrementing key to trigger the launch -> done sequence immediately when a message is dispatched. */
  launchKey?: number;
  /** Whether there is content ready to send (controls empty vs ready visual state). */
  hasContent?: boolean;
  /** Size preset: sm (32px), md (36px, default), lg (44px). */
  size?: "sm" | "md" | "lg";
  /** Duration (ms) of the launch flight before showing the checkmark. */
  launchDurationMs?: number;
  /** Duration (ms) to briefly show the confirmation checkmark after sending completes. Set 0 to disable. */
  confirmDurationMs?: number;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * 方案 A：液态棱镜发射发送按钮
 * 支持 empty / ready / sending / done 四态流转：
 * - 传入 launchKey 递增时，播放干净的「发射 -> 完成对勾 -> 归位」反馈，不绑定长时等待回复。
 * - 传入 loading=true 时，仅表示“发出动作本身”正在进行，完成后切入确认态。
 */
export const KineticSendButton = React.forwardRef<HTMLButtonElement, KineticSendButtonProps>(
  (
    {
      loading = false,
      launchKey = 0,
      hasContent = true,
      disabled = false,
      size = "md",
      launchDurationMs = 440,
      confirmDurationMs = 750,
      className,
      onPointerMove,
      onPointerLeave,
      ...props
    },
    ref
  ) => {
    const [phase, setPhase] = React.useState<"idle" | "launching" | "done">("idle");
    const prevLoadingRef = React.useRef(loading);
    const prevLaunchKeyRef = React.useRef(launchKey);
    const prevHasContentRef = React.useRef(hasContent);
    const timersRef = React.useRef<number[]>([]);

    const clearTimers = React.useCallback(() => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    }, []);

    // 处理外部 loading（发出动作本身进行中）
    React.useEffect(() => {
      const wasLoading = prevLoadingRef.current;
      prevLoadingRef.current = loading;

      if (loading) {
        clearTimers();
        setPhase("idle");
        return;
      }

      if (wasLoading && !loading && confirmDurationMs > 0) {
        clearTimers();
        setPhase("done");
        const t = window.setTimeout(() => {
          setPhase("idle");
        }, confirmDurationMs);
        timersRef.current.push(t);
      }
    }, [loading, confirmDurationMs, clearTimers]);

    // 处理 launchKey 触发的即时发射反馈（发射 -> 完成对勾 -> 归位）
    React.useEffect(() => {
      if (launchKey === prevLaunchKeyRef.current) return;
      prevLaunchKeyRef.current = launchKey;
      if (launchKey <= 0 || loading) return;

      clearTimers();
      const reduced = prefersReducedMotion();
      const flightMs = reduced ? 0 : launchDurationMs;

      if (flightMs > 0) {
        setPhase("launching");
        const t1 = window.setTimeout(() => {
          if (confirmDurationMs > 0) {
            setPhase("done");
            const t2 = window.setTimeout(() => {
              setPhase("idle");
            }, confirmDurationMs);
            timersRef.current.push(t2);
          } else {
            setPhase("idle");
          }
        }, flightMs);
        timersRef.current.push(t1);
      } else if (confirmDurationMs > 0) {
        setPhase("done");
        const t = window.setTimeout(() => {
          setPhase("idle");
        }, confirmDurationMs);
        timersRef.current.push(t);
      }
    }, [launchKey, loading, launchDurationMs, confirmDurationMs, clearTimers]);

    // 用户开始输入新内容时立即退出完成态，不阻塞连续发送
    React.useEffect(() => {
      const hadContent = prevHasContentRef.current;
      prevHasContentRef.current = hasContent;
      if (!hadContent && hasContent && phase === "done") {
        clearTimers();
        setPhase("idle");
      }
    }, [hasContent, phase, clearTimers]);

    React.useEffect(() => clearTimers, [clearTimers]);

    const isDisabled = disabled || loading || !hasContent;
    const visualState: KineticSendState = loading
      ? "sending"
      : phase === "launching"
        ? "sending"
        : phase === "done"
          ? "done"
          : isDisabled
            ? "empty"
            : "ready";

    const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerMove?.(e);
      if (visualState !== "ready" || prefersReducedMotion()) return;
      if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 5;
      const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 5;
      e.currentTarget.style.setProperty("--ksb-mx", `${dx.toFixed(1)}px`);
      e.currentTarget.style.setProperty("--ksb-my", `${dy.toFixed(1)}px`);
    };

    const handlePointerLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerLeave?.(e);
      e.currentTarget.style.removeProperty("--ksb-mx");
      e.currentTarget.style.removeProperty("--ksb-my");
    };

    return (
      <button
        ref={ref}
        type="button"
        disabled={isDisabled}
        aria-busy={loading || undefined}
        data-state={visualState}
        data-spinning={loading ? "true" : "false"}
        data-size={size}
        className={cn("ksb-btn", className)}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        {...props}
      >
        <span className="ksb-viewport" aria-hidden="true">
          {/* 双路径纸飞机（尾迹 + 箭体） */}
          <svg className="ksb-plane" width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              className="ksb-trail"
              d="M3 21L10 14"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M21.2 3.4L10.4 14.2M21.2 3.4L14.6 21.1L10.4 14.2L3.5 10L21.2 3.4Z"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor"
              fillOpacity="0.18"
            />
          </svg>

          {/* 仅在外部 loading=true 时显示的旋转加载弧 */}
          <svg className="ksb-spinner" viewBox="0 0 24 24" fill="none">
            <circle
              className="ksb-spinner-arc"
              cx="12"
              cy="12"
              r="8.5"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeDasharray="34 22"
            />
          </svg>

          {/* 弹性确认对勾 */}
          <svg className="ksb-check" width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
    );
  }
);

KineticSendButton.displayName = "KineticSendButton";
