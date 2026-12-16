import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  compress: true,
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/guide", destination: "/", permanent: true },
      { source: "/guide/:path*", destination: "/", permanent: true },
      { source: "/newyear-2027", destination: "/", permanent: true },
      { source: "/today-rank", destination: "/", permanent: true },
      { source: "/compatibility", destination: "/", permanent: true },
      { source: "/lucky-days-2027", destination: "/", permanent: true },
      { source: "/saju-types", destination: "/", permanent: true },
      { source: "/saju-types/:path*", destination: "/", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
      {
        source: "/(images|mascot|logo|groble|og)/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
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
