import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return ["auth", "workspaces", "meetings"].map((resource) => ({
      source: `/api/${resource}/:path*`,
      destination: `${process.env.AUTH_SERVER_URL || "http://localhost:3000"}/${resource}/:path*`,
    }));
  },
};

export default nextConfig;
