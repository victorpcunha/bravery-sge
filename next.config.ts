import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // O cache persistente do Turbopack (.next/dev/cache/turbopack) cresce sem
    // limite entre sessões (vercel/next.js#81161) e, ao chegar a dezenas de GB,
    // faz o `next dev` travar a máquina no start. Mantido desligado.
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
