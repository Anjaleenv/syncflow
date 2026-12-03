import type { NextConfig } from "next";
import { getBackendOrigin } from "./backend.config.mjs";

const nextConfig: NextConfig = {
  async rewrites() {
    const backend = getBackendOrigin();
    return ["auth", "workspaces", "meetings", "chat"].map((resource) => ({
      source: `/api/${resource}/:path*`,
      destination: `${backend}/${resource}/:path*`,
    }));
  },
};

export default nextConfig;
