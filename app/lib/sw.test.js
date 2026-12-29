import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";

describe("service worker cache versioning", () => {
  it("provides a non-empty NEXT_PUBLIC_BUILD_ID from next.config.mjs", () => {
    expect(typeof nextConfig.env?.NEXT_PUBLIC_BUILD_ID).toBe("string");
    expect(nextConfig.env.NEXT_PUBLIC_BUILD_ID.length).toBeGreaterThan(0);
  });

  it("derives CACHE_NAME from the v query parameter and cleans up old caches on activate", () => {
    const swSource = fs.readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");
    expect(swSource).toContain('searchParams.get("v")');
    expect(swSource).toContain("`family-foundation-${CACHE_VERSION}`");
    expect(swSource).toContain("key !== CACHE_NAME");
    expect(swSource).toContain("caches.delete(key)");
  });
});
