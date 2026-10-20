module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      // A cor da marca muda com o produto: as variáveis --marca-* ficam em index.css.
      colors: {
        marca: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((tom) => [tom, `rgb(var(--marca-${tom}) / <alpha-value>)`])
        ),
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px -4px rgba(15, 23, 42, 0.08)",
        elevado: "0 10px 30px -10px rgb(var(--marca-700) / 0.35)",
      },
      keyframes: {
        surgir: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        surgir: "surgir 0.35s ease-out both",
      },
    },
  },
  plugins: [],
};
