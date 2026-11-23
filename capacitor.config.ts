import type { CapacitorConfig } from '@capacitor/cli';

// appId is the Android applicationId and the iOS bundle identifier. It uses only
// letters and dots so the same value is valid on both platforms. Change it here,
// then follow docs/BUILD.md ("Changing the app ID") before the first store release.
const config: CapacitorConfig = {
  appId: 'io.github.asrivastavacuratorialws.cubbonscience',
  appName: 'Cubbon Science',
  webDir: 'dist',
  backgroundColor: '#F3F6F1',
  android: {
    // The app is fully offline: nothing is loaded from the network.
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DEFAULT',
    },
  },
};

export default config;
