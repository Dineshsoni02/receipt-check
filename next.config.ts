import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Without these two settings, `next dev` writes an AGENTS.md into the project.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    serverActions: {
      // Photos of modern phones. Next.js allows 1 MB by default.
      bodySizeLimit: "25mb",
    },
  },
  headers() {
    return Promise.resolve([
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ]);
  },
};

export default config;
