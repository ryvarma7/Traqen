import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        // ── Monochrome black + white palette (matches login page) ────────────
        background:   "#000000",   // pure black — same as auth pages, app base
        foreground:   "#EDEDED",   // off-white text — cuts halation on black
        surface:      "#0A0A0A",   // sidebar / section surface
        border:       "#1F1F1F",   // hairline divider — reads as an edge, not an outline
        // Tonal elevation ramp: base #000 → surface #0A0A0A → card #111111.
        // Cards sit ABOVE the sidebar rather than matching it, so panels read
        // as elevation instead of outlines (see `--color-card` in globals.css).
        card: {
          DEFAULT: "#111111",   // card surface — one step up from `surface`
          hover:   "#171717",   // hover / pressed lift
        },
        muted: {
          DEFAULT:    "#111111",   // tinted muted surface
          foreground: "#A1A1A1",   // secondary text — still clears 4.5:1 on black
        },
        accent: {
          DEFAULT:    "#D4F24A",   // restrained lime — focus, active nav, selection
          foreground: "#0A0A0A",
          soft:       "#1A1F0A",   // dark tint behind accents
          subtle:     "#242B0F",   // hover states
        },
        // ── Semantic colours (toned down to sit inside the black palette) ─────
        success: {
          DEFAULT: "#4CC38A",
          soft:    "#0C2418",
          border:  "#235C3D",
        },
        danger: {
          DEFAULT: "#E5484D",
          soft:    "#2A1215",
          border:  "#6B262B",
        },
        warning: {
          DEFAULT: "#D7A642",
          soft:    "#27200D",
          border:  "#5E4C1D",
        },
        info: {
          DEFAULT: "#6BA6F5",
          soft:    "#0D1B2E",
          border:  "#264B76",
        },
        // ── Olive scale (kept for compatibility — now neutral greys) ─────────
        olive: {
          50:  "#0E0E0E",
          100: "#131313",
          200: "#1A1A1A",
          300: "#232323",
          400: "#2E2E2E",
          500: "#474747",
          600: "#616161",
          700: "#828282",
          800: "#A8A8A8",
          900: "#D4D4D4",
        },
      },
      borderRadius: {
        card:  "16px",   // large panels (reference dashboard)
        field: "10px",   // inputs, buttons, pills, rows
      },
      boxShadow: {
        lift:   "0 4px 18px rgba(0, 0, 0, 0.50)",
        sheet:  "0 -8px 36px rgba(0, 0, 0, 0.60)",
        modal:  "0 16px 48px rgba(0, 0, 0, 0.70)",
        glow:   "0 0 0 3px rgba(255, 255, 255, 0.12)",
        inset:  "inset 0 1px 3px rgba(0, 0, 0, 0.30)",
        // Elevation is carried by surface tone, not shadow — these are the
        // only shadows in the system and they stay deliberately faint.
        panel:  "0 1px 2px rgba(0, 0, 0, 0.40)",
        "panel-lift": "0 8px 24px -8px rgba(0, 0, 0, 0.60)",
      },
      fontFamily: {
        sans: ["var(--font-raleway)", "system-ui", "sans-serif"],
        mono: ["var(--font-raleway)", "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": ["0.75rem",   { lineHeight: "1rem" }],
        xs:    ["0.8125rem", { lineHeight: "1.25rem" }],
        sm:    ["0.875rem",  { lineHeight: "1.375rem" }],
        base:  ["1rem",      { lineHeight: "1.5rem" }],
        lg:    ["1.125rem",  { lineHeight: "1.625rem" }],
        xl:    ["1.5rem",    { lineHeight: "2rem" }],
        "2xl": ["1.75rem",   { lineHeight: "2.25rem" }],
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to:   { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to:   { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up":   "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};
export default config;
