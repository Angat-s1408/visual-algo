/** @type {import('next').NextConfig} */
const backendUrl = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

const nextConfig = {
  poweredByHeader: false,
  async rewrites() {
    if (!backendUrl) {
      return [];
    }
    return {
      beforeFiles: [
        {
          source: "/api/:path*",
          destination: `${backendUrl}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
