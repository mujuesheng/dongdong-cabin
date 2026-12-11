import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dongdong.cabin',
  appName: '东东的小屋',
  webDir: 'dist-static',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0b0e18',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
