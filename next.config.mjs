/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/api/sync": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
};

export default nextConfig;
