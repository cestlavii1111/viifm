import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Contact became the About page (Dec 2026); keep old links working.
  async redirects() {
    return [{ source: "/contact", destination: "/about", permanent: false }];
  },
};

export default nextConfig;
