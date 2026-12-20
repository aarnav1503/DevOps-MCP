import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        surface: "hsl(var(--surface))",
        border: "hsl(var(--border))",
        input: "hsl(var(--border))",
        ring: "hsl(var(--primary))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          hover: "hsl(var(--primary-hover))",
          subtle: "hsl(var(--primary-subtle))",
          foreground: "hsl(0 0% 100%)",
        },
        muted: { DEFAULT: "hsl(var(--background))", foreground: "hsl(var(--muted-foreground))" },
        secondary: { DEFAULT: "hsl(var(--background))", foreground: "hsl(var(--secondary-foreground))" },
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        danger: "hsl(var(--danger))",
        destructive: { DEFAULT: "hsl(var(--danger))", foreground: "hsl(0 0% 100%)" },
        card: { DEFAULT: "hsl(var(--surface))", foreground: "hsl(var(--foreground))" },
        accent: { DEFAULT: "hsl(var(--primary-subtle))", foreground: "hsl(var(--primary))" },
      },
      borderRadius: { card: "12px", control: "8px" },
      fontFamily: { sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(23,36,59,0.04)" },
      width: { sidebar: "248px" },
      height: { header: "64px" },
    },
  },
  plugins: [animate],
} satisfies Config;
