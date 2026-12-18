import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/plano",
        destination: "https://claude.ai/artifact/Wy25YNdTahTG3QPeuKPVui",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
