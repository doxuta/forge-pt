import {
  createAppleSplashScreens,
  defaultSplashScreenName,
  defineConfig,
  minimal2023Preset,
} from "@vite-pwa/assets-generator/config";

// The source art is already a full-bleed square with the glyph inside the maskable safe zone, so
// the preset's default 0.3 padding on a white background would only add a white frame.
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0 },
    apple: { ...minimal2023Preset.apple, padding: 0 },
    // iOS launch screens, light and dark, so the installed app never opens on a blank light page
    // in dark mode. The icon spans 22% of the width on the page colour. Regenerate with
    // `pnpm -C apps/web exec pwa-assets-generator --no-override` (keeps the icons byte-identical;
    // it also skips existing splash files, so empty public/splash/ first, keeping the folder).
    // The generator also writes landscape files: delete them, index.html links only the portrait
    // ones (iPhones launch upright).
    appleSplashScreens: createAppleSplashScreens(
      {
        padding: 0.78,
        resizeOptions: { fit: "contain", background: "#F2F2F7" },
        darkResizeOptions: { fit: "contain", background: "#000000" },
        // The default quality 60 keeps ~8 colours: the flame gradient bands and its notch is lost.
        // 100 still writes a palette PNG (256 colours) and comes out smaller.
        png: { compressionLevel: 9, quality: 100 },
        name: (landscape, size, dark) => `splash/${defaultSplashScreenName(landscape, size, dark)}`,
      },
      [
        "iPhone 17 Pro Max", // 440x956@3, also 16 Pro Max
        "iPhone Air", // 420x912@3
        "iPhone 16 Plus", // 430x932@3, also 15 Plus, 14 Pro Max
        "iPhone 14 Plus", // 428x926@3, also 13/12 Pro Max
        "iPhone 11 Pro Max", // 414x896@3, also XS Max
        "iPhone 11", // 414x896@2, also XR
        "iPhone 17 Pro", // 402x874@3, also 17, 16 Pro
        "iPhone 16", // 393x852@3, also 15, 15 Pro, 14 Pro
        "iPhone 16e", // 390x844@3, also 14, 13, 12
        "iPhone X", // 375x812@3, also XS, 11 Pro, 12/13 mini
      ],
    ),
  },
  images: ["public/forge-icon.svg"],
});
