import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#FAF6EF",
        ink: "#12233A",
        red: "#C4342B",
        green: "#1F7A5C",
        grey: "#8A8F98",
        rule: "#E4DCCB",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "Arial", "sans-serif"],
        urdu: [
          "var(--font-urdu)",
          "Noto Nastaliq Urdu",
          "serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(18,35,58,0.05), 0 14px 36px -20px rgba(18,35,58,0.22)",
        paper: "0 2px 3px rgba(18,35,58,0.08), 0 20px 42px -18px rgba(18,35,58,0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
