import type { NextConfig } from "next";

import { imageHosts } from "./src/lib/imageHosts";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      ...imageHosts.map((hostname) => ({
        protocol: "https" as const,
        hostname,
      })),
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "127.0.0.1" },
    ],
  },
};
export default nextConfig;
