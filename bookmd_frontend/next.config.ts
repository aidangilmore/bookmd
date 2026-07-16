import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["temporal-polyfill", "@dayflow/plugin-drag"],
};

export default nextConfig;
