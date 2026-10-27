import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

// The source art is already a full-bleed square with the glyph inside the maskable safe zone, so
// the preset's default 0.3 padding on a white background would only add a white frame.
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0 },
    apple: { ...minimal2023Preset.apple, padding: 0 },
  },
  images: ["public/forge-icon.svg"],
});
