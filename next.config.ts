import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  compress: true,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400,
    qualities: [35, 60, 70, 75, 80, 85],
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [32, 64, 128, 256, 384],
    localPatterns: [
      { pathname: "/images/**", search: "?v=nb3" },
      { pathname: "/images/**", search: "" },
      { pathname: "/mascot/**", search: "?v=nb3" },
      { pathname: "/mascot/**", search: "" },
      { pathname: "/logo/**", search: "?v=nb3" },
      { pathname: "/logo/**", search: "" },
      { pathname: "/groble/**", search: "" },
      { pathname: "/og/**", search: "" },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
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
