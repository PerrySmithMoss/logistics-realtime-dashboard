import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    const revision = process.env.VERCEL_GIT_COMMIT_SHA;
    const deployment = process.env.VERCEL_URL;
    const releaseHeaders = revision && /^[a-f0-9]{40}$/.test(revision) &&
      deployment && /^[a-z0-9-]+\.vercel\.app$/.test(deployment)
      ? [{
          source: "/",
          headers: [
            { key: "X-App-Revision", value: revision },
            { key: "X-App-Deployment", value: deployment },
          ],
        }]
      : [];
    return releaseHeaders;
  },
  agentRules: false,
  allowedDevOrigins: ["127.0.0.1"],
  transpilePackages: ["@fleet/common"],
};

export default nextConfig;
