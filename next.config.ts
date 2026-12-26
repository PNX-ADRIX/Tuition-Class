import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The academy is also shown from a developer's laptop, and Next.js's round mark would lie on the phone's bottom bar.
  devIndicators: false,
  // Both database drivers load their own files at run time, so they stay out of the bundle.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  // Read while the program runs, so a release for Vercel has to carry them.
  outputFileTracingIncludes: { "/*": [".demo/*", "node_modules/@electric-sql/pglite/dist/pglite.{wasm,data}"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    optimizePackageImports: ["@phosphor-icons/react"],
    // Two separate layouts (website and system) can't share one not-found page.
    globalNotFound: true,
    // Student lists arrive as Excel files through a form.
    serverActions: { bodySizeLimit: "4mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
