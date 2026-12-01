import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // fontkit reads its own data files at runtime, which breaks when it is bundled; it is only
  // used on the server, at build time, to find which characters the PDF font covers.
  serverExternalPackages: ["fontkit"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
