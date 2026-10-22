import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.brennon.calorietracker',
  appName: 'Calorie Tracker',
  webDir: 'dist',
  android: {
    // Keep content clear of the status and navigation bars on Android 15+.
    adjustMarginsForEdgeToEdge: 'force',
  },
  plugins: {
    // Route fetch() through native HTTP so the food APIs work without CORS issues.
    CapacitorHttp: { enabled: true },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#1f6f4a',
    },
  },
};

export default config;
