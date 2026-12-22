/** @type {import('next').NextConfig} */
// GitHub Pages serves this repo at https://dark123-art.github.io/<repo>/, so the base path must match the repo name.
const basePath = '/briefready-codewarrior'

const nextConfig = {
  output: 'export',
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  trailingSlash: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
