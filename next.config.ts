import type { NextConfig } from "next";
import { BASE_PATH } from "./lib/base-path";

const nextConfig: NextConfig = {
  basePath: BASE_PATH,
  reactStrictMode: true,
  serverExternalPackages: ["better-sqlite3"],
  experimental: {
    serverActions: {
      // The browser posts to bricodev.com while Railway may see its own host.
      allowedOrigins: ["bricodev.com"],
      bodySizeLimit: "32mb",
    },
  },
};

export default nextConfig;
