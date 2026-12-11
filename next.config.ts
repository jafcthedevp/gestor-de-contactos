import type { NextConfig } from "next";
import { SERVER_ACTION_BODY_LIMIT_BYTES } from "./src/lib/photo";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // R9: el formulario de contacto lleva la foto (máx. 2 MB). El valor por defecto (1 MB) la
      // cortaría; el peso exacto lo valida el servidor.
      bodySizeLimit: SERVER_ACTION_BODY_LIMIT_BYTES,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
