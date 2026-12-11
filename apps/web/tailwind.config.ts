import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17243d",
        muted: "#718096",
        brand: "#5145e5",
      },
      boxShadow: { card: "0 12px 40px rgba(27, 38, 66, .07)" },
    },
  },
  plugins: [],
};
export default config;
