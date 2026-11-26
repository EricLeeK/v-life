import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}", "supabase/functions/_shared/*.test.ts"],
  },
  resolve: {
    alias: [
      { find: /^lucide-react$/, replacement: path.resolve(__dirname, "./src/components/icons/lucideBridge.tsx") },
      { find: "lucide-react-raw", replacement: path.resolve(__dirname, "./node_modules/lucide-react") },
      { find: "@/registry", replacement: path.resolve(__dirname, "./src/vendor/uiarc/registry") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      { find: "@modules", replacement: path.resolve(__dirname, "./supabase/functions/_shared/moduleRegistry.ts") },
    ],
  },
});
