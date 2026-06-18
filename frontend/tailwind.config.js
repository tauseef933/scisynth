/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          bg:             "#0A0F1E",
          surface:        "#111827",
          raised:         "#1C2333",
          border:         "#2D3748",
          accent:         "#6366F1",
          "accent-hover": "#4F46E5",
          "accent-glow":  "rgba(99,102,241,0.15)",
          "text-primary": "#F9FAFB",
          "text-secondary":"#9CA3AF",
          "text-muted":   "#4B5563",
          success:        "#10B981",
          warning:        "#F59E0B",
          danger:         "#EF4444",
        },
      },
      animation: {
        "fade-slide-up": "fadeSlideUp 0.3s ease forwards",
        "pulse-slow":    "pulse 2s cubic-bezier(0.4,0,0.6,1) infinite",
      },
      keyframes: {
        fadeSlideUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
      },
      typography: {
        DEFAULT: {
          css: {
            "--tw-prose-body":         "#D1D5DB",
            "--tw-prose-headings":     "#FFFFFF",
            "--tw-prose-lead":         "#9CA3AF",
            "--tw-prose-links":        "#818CF8",
            "--tw-prose-bold":         "#FFFFFF",
            "--tw-prose-counters":     "#6B7280",
            "--tw-prose-bullets":      "#4B5563",
            "--tw-prose-hr":           "#2D3748",
            "--tw-prose-quotes":       "#F9FAFB",
            "--tw-prose-quote-borders":"#2D3748",
            "--tw-prose-captions":     "#9CA3AF",
            "--tw-prose-code":         "#A5B4FC",
            "--tw-prose-pre-code":     "#E2E8F0",
            "--tw-prose-pre-bg":       "#1C2333",
            "--tw-prose-th-borders":   "#2D3748",
            "--tw-prose-td-borders":   "#1C2333",
          },
        },
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
