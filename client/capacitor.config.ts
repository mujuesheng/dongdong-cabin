import type { CapacitorConfig } from '@capacitor/cli';

const appTarget = (process.env.VITE_APP_TARGET || '').trim().toLowerCase();
const isMobileGame = appTarget === 'mobile-game';

const webDir =
  process.env.CAP_WEB_DIR ||
  (isMobileGame
    ? 'dist-mobile-game'
    : appTarget === 'mobile-study'
      ? 'dist-mobile-study'
      : 'dist-static');

const config: CapacitorConfig = {
  appId: isMobileGame ? 'com.furrytown.game' : 'com.dongdong.cabin',
  appName: isMobileGame ? '福瑞小镇' : '东东的小屋',
  webDir,
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b0e18',
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
