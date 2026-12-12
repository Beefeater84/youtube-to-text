import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: "standalone",
  // pg is a Node-only driver; keep it out of the bundler.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
