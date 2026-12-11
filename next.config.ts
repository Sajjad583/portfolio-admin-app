import type { NextConfig } from "next";

const API_URL = (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Panel pages sit behind a client-side session gate (<Shell>) that holds
    // back {children} until /api/auth/me answers, so implicit instant-navigation
    // validation would flag every page as "dropped". Validate opt-ins only.
    instantInsights: { validationLevel: "manual-warning" },
  },
  // The browser only ever calls same-origin /api/...; Next proxies it to the API.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
