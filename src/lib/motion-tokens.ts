/** V-Life motion tokens: the JS side of the --ease-* / --duration-* tokens in src/index.css.
 *
 * App code reads `curve`, `cssCurve`, `durationMs` and `motionTokens.transition` (one entry per
 * role). The vendored UIArc components import `motionTokens` through this file, so their shared
 * presets are remapped here rather than in the pinned vendor sources:
 *
 * - `ease.enter` → ease-out, `ease.exit` → ease-in, `ease.inOut` → ease-in-out.
 * - `ease.standard` → ease-in: UIArc uses it mostly for leaving parts (old text, old icon, a closing
 *   list), so it takes the exit curve.
 * - Springs stay springs (UIArc converts them with its own `physical()`), but none overshoot:
 *   `snappy` settles like ease-out-strong and `morph` resizes without bouncing past its size.
 *   `smooth` settles a touch quicker (0.34s vs 0.4s visualDuration). */
import { motionTokens as upstream } from "@/vendor/uiarc/registry/motion-tokens";

type Bezier = readonly [number, number, number, number];

export const curve = {
  /** Entrances: toasts, menus, popovers, dialogs, drawers. */
  out: [0, 0, 0.58, 1],
  /** Small parts settling right after a click. */
  outStrong: [0.22, 1, 0.36, 1],
  /** Exits only. */
  in: [0.42, 0, 1, 1],
  /** Stays on screen and changes place or size. */
  inOut: [0.42, 0, 0.58, 1],
  /** Small playful confirmations. */
  overshoot: [0.34, 1.56, 0.64, 1],
} as const satisfies Record<string, Bezier>;

const SPRING_LINEAR = "linear(0, .32, .78, 1.04, 1.09, 1.06, 1.02, 1, .99, .99, 1)";
const supportsLinearEasing =
  typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("animation-timing-function", SPRING_LINEAR);

/** The same curves as CSS strings, for the Web Animations API. */
export const cssCurve = {
  out: "cubic-bezier(0, 0, .58, 1)",
  outStrong: "cubic-bezier(.22, 1, .36, 1)",
  in: "cubic-bezier(.42, 0, 1, 1)",
  inOut: "cubic-bezier(.42, 0, .58, 1)",
  overshoot: "cubic-bezier(.34, 1.56, .64, 1)",
  /** Release after a drag, where no library spring is available. */
  spring: supportsLinearEasing ? SPRING_LINEAR : "cubic-bezier(.22, 1, .36, 1)",
} as const;

export const durationMs = {
  press: 120,
  sm: 200,
  smExit: 150,
  md: 300,
  mdExit: 240,
  lg: 400,
  lgExit: 350,
  disclosureIn: 280,
  disclosureOut: 200,
  directional: 240,
  actionResult: 240,
} as const;

const seconds = (ms: number) => ms / 1000;

export const motionTokens = {
  ...upstream,
  ease: {
    enter: curve.out,
    exit: curve.in,
    standard: curve.in,
    inOut: curve.inOut,
  },
  spring: {
    ...upstream.spring,
    snappy: { type: "spring", visualDuration: 0.26, bounce: 0 } as const,
    smooth: { type: "spring", visualDuration: 0.34, bounce: 0 } as const,
    morph: { type: "spring", visualDuration: 0.42, bounce: 0 } as const,
    /** Drag-to-reorder feel (SortableList). `dragSettle` springs items into
     * their slots (~0.25s, damping ratio ≈ 0.77 — barely overshoots);
     * `dragFollow` lets the carried item trail the pointer with a slight,
     * hand-like lag. Ripple stagger is 24ms per ripple step, amplitude
     * ×0.7 per step (see SortableEngine). */
    dragSettle: { type: "spring", stiffness: 380, damping: 30 } as const,
    dragFollow: { type: "spring", stiffness: 420, damping: 34 } as const,
  },
  /** Motion-library transitions, one per role. */
  transition: {
    /** A selection pill or tab indicator gliding to its new item. */
    indicator: { duration: seconds(durationMs.md), ease: curve.inOut },
    /** Items making room while a list reorders or filters. */
    reflow: { duration: seconds(durationMs.md), ease: curve.inOut },
    /** A chevron or icon settling after a click. */
    settle: { duration: seconds(durationMs.sm), ease: curve.outStrong },
    /** A switch knob landing. */
    knob: { duration: seconds(durationMs.sm * 1.5), ease: curve.overshoot },
    /** A panel or menu arriving. */
    enter: { duration: seconds(durationMs.md), ease: curve.out },
    /** A panel or menu leaving. */
    exit: { duration: seconds(durationMs.mdExit), ease: curve.in },
    /** Height opening or closing in place. */
    resize: { duration: seconds(durationMs.md), ease: curve.inOut },
  },
};
