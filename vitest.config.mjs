import { transformWithOxc } from "vite";
import { defineConfig } from "vitest/config";

function jsxInJsPlugin() {
  return {
    name: "jsx-in-js",
    enforce: "pre",
    async transform(code, id) {
      if (!id.endsWith(".js") || id.includes("node_modules")) return null;
      return transformWithOxc(code, id, {
        lang: "jsx",
        jsx: { runtime: "automatic" },
      });
    },
  };
}

export default defineConfig({
  plugins: [jsxInJsPlugin()],
  test: {
    environment: "jsdom",
    globals: false,
    exclude: ["e2e/**", "node_modules/**"],
  },
});
