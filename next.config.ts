import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["framer-motion"],
  serverExternalPackages: [
    "@firebase/firestore",
    "protobufjs",
    "@grpc/proto-loader",
    "firebase",
  ],
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
