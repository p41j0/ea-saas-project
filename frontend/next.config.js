/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ['localhost', 'api.easaas.local'],
  },
};

module.exports = nextConfig;
