import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// GitHub Pages user site: served from the domain root, so base stays '/'.
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    // Kept apart from public/assets, whose historical URLs (CV, artwork) must stay stable.
    assetsDir: 'static',
    sourcemap: false,
    target: 'es2022',
    // The lazy stage (three + shaders) is ~1.2 MB raw, ~330 kB gzipped, and loads after the content.
    chunkSizeWarningLimit: 1300,
  },
  // Stage loads lazily; declaring its dependencies avoids a mid-session re-bundle (two Reacts).
  optimizeDeps: {
    include: [
      'react',
      'react-dom/client',
      'react/jsx-dev-runtime',
      '@react-three/fiber',
      'three',
      'three/addons/math/ConvexHull.js',
      'three/addons/postprocessing/EffectComposer.js',
      'three/addons/postprocessing/OutputPass.js',
      'three/addons/postprocessing/Pass.js',
      'three/addons/postprocessing/UnrealBloomPass.js',
      'gsap',
      'gsap/ScrollTrigger',
    ],
  },
  server: {
    port: 5173,
    strictPort: true,
    // INCURSION_NO_HMR keeps lab captures stable while other modules are being edited.
    hmr: process.env.INCURSION_NO_HMR ? false : undefined,
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    // They check geometry, not speed: beside the browser tests they have run twelve times slower.
    testTimeout: 20_000,
  },
});
