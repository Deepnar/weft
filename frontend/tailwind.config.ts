import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";
import plugin from "tailwindcss/plugin";

/** Weft design tokens. The reasoning is in documentation/design-system.md. */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Large desktop screens at full size.
      screens: { "3xl": "2100px" },
      colors: {
        canvas: "#F7F9F9",
        surface: "#FFFFFF",
        ink: "#16212B",
        "ink-soft": "#44525F",
        "ink-faint": "#5C6A76",
        background: "#F7F9F9",
        foreground: "#16212B",
        card: { DEFAULT: "#FFFFFF", foreground: "#16212B" },
        primary: { DEFAULT: "#0C4A3E", foreground: "#FFFFFF", hover: "#083429" },
        secondary: { DEFAULT: "#44525F", foreground: "#FFFFFF" },
        muted: { DEFAULT: "#EDF1F1", foreground: "#5C6A76" },
        strip: { DEFAULT: "#C3DAD2", long: "#6FA593" },
        accent: { DEFAULT: "#E3EFEB", foreground: "#0C4A3E" },
        destructive: { DEFAULT: "#B3262E", foreground: "#FFFFFF" },
        danger: "#B3262E",
        border: "#DFE5E6",
        input: "#A9B5B9",
        ring: "#0C4A3E",
        success: "#1C6B4F",
        warning: "#8A5A00",
        info: "#2B5C8A",
      },
      fontFamily: {
        sans: ["var(--font-archivo)", "system-ui", "sans-serif"],
        // Room codes and times are set in the same face, narrowed.
        mono: ["var(--font-archivo)", "system-ui", "sans-serif"],
      },
      borderRadius: { lg: "8px", md: "6px", sm: "3px" },
      boxShadow: { sm: "none", md: "0 6px 20px -8px rgb(22 33 43 / 0.25)" },
      keyframes: {
        "weave-across": { from: { clipPath: "inset(0 45% 0 0)" }, to: { clipPath: "inset(0 0 0 0)" } },
      },
      animation: {
        "weave-across": "weave-across 500ms cubic-bezier(0.22, 0.8, 0.3, 1) both",
      },
    },
  },
  plugins: [
    // Screens that stay in place while they are scrolled through: only where they fit and motion is welcome.
    plugin(({ addVariant }) => addVariant("pin", "@media (prefers-reduced-motion: no-preference) and (min-height: 620px)")),
    animate],
};

export default config;
