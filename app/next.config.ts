import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Phone testing over an HTTPS tunnel (docs/android.md): DEV_TUNNEL_HOST=abc.trycloudflare.com
  allowedDevOrigins: process.env.DEV_TUNNEL_HOST ? [process.env.DEV_TUNNEL_HOST] : [],
  partialPrefetching: true,
  turbopack: {
    // @anchor-lang/core's browser build mentions `fs` (NodeWallet, never used in the app).
    resolveAlias: {
      fs: { browser: "./src/lib/shims/empty.ts" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
