/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    transpilePackages: ['@repo-gen/shared', '@repo-gen/types'],
}

module.exports = nextConfig
