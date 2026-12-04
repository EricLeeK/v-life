import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        chart: {
          1: "hsl(var(--chart-1))",
          2: "hsl(var(--chart-2))",
          3: "hsl(var(--chart-3))",
          4: "hsl(var(--chart-4))",
          5: "hsl(var(--chart-5))",
        },
        cat: {
          green: "hsl(var(--cat-green))",
          "green-bg": "hsl(var(--cat-green-bg))",
          blue: "hsl(var(--cat-blue))",
          "blue-bg": "hsl(var(--cat-blue-bg))",
          orange: "hsl(var(--cat-orange))",
          "orange-bg": "hsl(var(--cat-orange-bg))",
          teal: "hsl(var(--cat-teal))",
          "teal-bg": "hsl(var(--cat-teal-bg))",
          purple: "hsl(var(--cat-purple))",
          "purple-bg": "hsl(var(--cat-purple-bg))",
          yellow: "hsl(var(--cat-yellow))",
          "yellow-bg": "hsl(var(--cat-yellow-bg))",
          red: "hsl(var(--cat-red))",
          "red-bg": "hsl(var(--cat-red-bg))",
        },
      },
      borderRadius: {
        micro: "var(--radius-micro)",
        control: "var(--radius-control)",
        overlay: "var(--radius-overlay)",
        surface: "var(--radius-surface)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      /* 动效曲线与时长：值在 index.css 的 --ease-* / --duration-*，这里只做映射 */
      transitionTimingFunction: {
        DEFAULT: "var(--ease-out)",
        linear: "linear",
        in: "var(--ease-in)",
        out: "var(--ease-out)",
        "in-out": "var(--ease-in-out)",
        "out-strong": "var(--ease-out-strong)",
        overshoot: "var(--ease-overshoot)",
        spring: "var(--ease-spring)",
      },
      transitionDuration: {
        press: "var(--duration-press)",
        sm: "var(--duration-sm)",
        "sm-exit": "var(--duration-sm-exit)",
        md: "var(--duration-md)",
        "md-exit": "var(--duration-md-exit)",
        lg: "var(--duration-lg)",
        "lg-exit": "var(--duration-lg-exit)",
      },
      /* animate-in / animate-out 未写 duration-* 时：入场 sm，退场 sm-exit */
      animationDuration: {
        DEFAULT: "var(--tw-animate-duration, var(--duration-sm))",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        /* ===== Beautiful UI 动效体系（暖色身份不变，仅引入动效） ===== */
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "pop-in": {
          "0%": { opacity: "0", scale: "0.95" },
          "100%": { opacity: "1", scale: "1" },
        },
        "stream-in": {
          "0%": { opacity: "0", transform: "translateY(2px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "caret-blink": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
        "eq-bounce": {
          "0%, 100%": { transform: "scaleY(0.35)" },
          "50%": { transform: "scaleY(1)" },
        },
        "shimmer-text": {
          "0%": { backgroundPosition: "150% center" },
          "100%": { backgroundPosition: "-50% center" },
        },
        "pixel-on": {
          "0%, 100%": { opacity: "0.15" },
          "18%, 42%": { opacity: "1" },
          "62%": { opacity: "0.15" },
        },
      },
      animation: {
        "accordion-down": "accordion-down var(--duration-sm) var(--ease-out)",
        "accordion-up": "accordion-up var(--duration-sm-exit) var(--ease-in)",
        "fade-up": "fade-up var(--duration-md) var(--ease-out) both",
        "fade-in": "fade-in var(--duration-sm) var(--ease-out) both",
        "pop-in": "pop-in var(--duration-sm) var(--ease-out) both",
        "stream-in": "stream-in var(--duration-sm) var(--ease-out) both",
        "caret-blink": "caret-blink 1s step-end infinite",
        "eq-bounce": "eq-bounce 1s ease-in-out infinite",
        "shimmer-text": "shimmer-text 2s linear infinite",
        "pixel-on": "pixel-on 1.4s ease-in-out infinite",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    /* tailwindcss-animate 不设曲线（落到 CSS 默认 ease）：入场一律 ease-out，退场一律 ease-in */
    plugin(({ addUtilities }) => {
      addUtilities({
        ".animate-in": {
          "--tw-animate-duration": "var(--duration-sm)",
          animationTimingFunction: "var(--ease-out)",
        },
        ".animate-out": {
          "--tw-animate-duration": "var(--duration-sm-exit)",
          animationTimingFunction: "var(--ease-in)",
        },
        "@media (prefers-reduced-motion: reduce)": {
          ".animate-in, .animate-out": {
            "--tw-enter-scale": "1 !important",
            "--tw-exit-scale": "1 !important",
            "--tw-enter-translate-x": "0 !important",
            "--tw-enter-translate-y": "0 !important",
            "--tw-exit-translate-x": "0 !important",
            "--tw-exit-translate-y": "0 !important",
          },
        },
      });
    }),
  ],
} satisfies Config;
