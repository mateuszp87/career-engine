import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Job data is read from web/data at request time; make sure it ships with the server functions
  outputFileTracingIncludes: { "/**": ["./data/**/*"] },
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
