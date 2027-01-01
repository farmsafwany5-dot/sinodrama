// Capacitor configuration — ready to convert SinoDrama to an Android APK
// See README.md for step-by-step Capacitor build instructions.
const config = {
  appId: 'app.sinodrama.cdrama',
  appName: 'سينو دراما',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0b0b0f',
    buildOptions: {
      keystorePath: undefined,
      keystoreAlias: undefined,
    },
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#0b0b0f',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0b0b0f',
    },
  },
}

export default config
