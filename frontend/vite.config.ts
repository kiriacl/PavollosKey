import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  envDir: "..",
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:3001", changeOrigin: true } },
  },
  plugins: [react(), tailwindcss()],
  // O app e as bibliotecas 3D da raiz precisam compartilhar a mesma instância de React.
  resolve: { dedupe: ["react", "react-dom", "three", "@react-three/fiber"] },
});
