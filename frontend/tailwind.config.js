export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        burgundy: { DEFAULT: "#8B1538", 700: "#74112f", 50: "#fbeef2" },
        cream: "#FFF8F0",
        coral: { DEFAULT: "#F26B5B", 600: "#dd5646" },
        paper: "#FAFAF8",
        ink: "#242424",
      },
      fontFamily: { display: ["'Fraunces Variable'", "Georgia", "serif"], sans: ["'Manrope Variable'", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(36,36,36,.05), 0 8px 24px -12px rgba(139,21,56,.18)", lift: "0 18px 40px -16px rgba(139,21,56,.35)" },
      borderRadius: { "4xl": "2rem" },
    },
  },
  plugins: [],
};
