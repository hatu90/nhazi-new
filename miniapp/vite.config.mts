import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import zaloMiniApp from "zmp-vite-plugin";

// `root` is this folder: the repo's Next.js app is a different project.
export default () =>
  defineConfig({
    root: "./",
    plugins: [zaloMiniApp(), react()],
    // MapLibre uses BigInt, which the default target rejects.
    build: { target: "es2020" },
    // `@billing`: the invoice calculation shared with the server and web, from the repo root.
    resolve: { alias: { "@": path.resolve(__dirname, "src"), "@billing": path.resolve(__dirname, "../lib/billing") } },
    server: { fs: { allow: [__dirname, path.resolve(__dirname, "../lib/billing")] } },
  });
