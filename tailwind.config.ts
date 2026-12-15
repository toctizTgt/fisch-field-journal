import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    screens: {
      sm: "601px",
      md: "768px",
      lg: "961px",
      xl: "1280px",
    },
    extend: {
      colors: {
        "ocean-ink": "var(--ocean-ink)",
        abyss: "var(--abyss)",
        "harbor-teal": "var(--harbor-teal)",
        "sea-glass": "var(--sea-glass)",
        foam: "var(--foam)",
        parchment: "var(--parchment)",
        brass: "var(--brass)",
        coral: "var(--coral)",
        slate: "var(--slate)",
      },
      fontFamily: {
        display: ["var(--font-manrope)", "sans-serif"],
        sans: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-ibm-plex-mono)", "monospace"],
      },
      transitionDuration: {
        hover: "var(--motion-hover)",
        panel: "var(--motion-panel)",
        page: "var(--motion-page)",
      },
      transitionTimingFunction: {
        harbor: "var(--ease-harbor)",
      },
    },
  },
  plugins: [],
};

export default config;
