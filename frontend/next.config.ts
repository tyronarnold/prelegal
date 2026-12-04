import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Built to static files in out/, which the FastAPI backend serves.
  output: "export",
  // Emit login/index.html rather than login.html, so the backend serves /login/ as a directory.
  trailingSlash: true,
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
