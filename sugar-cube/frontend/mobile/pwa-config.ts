/**
 * PWA Mobile Companion Configuration
 * Offline-first, works on low bandwidth
 * Companion to terminal/desktop - not primary interface
 */

export interface PWAManifest {
  name: string;
  shortName: string;
  description: string;
  icons: Array<{ src: string; sizes: string; type: string }>;
  startUrl: string;
  display: string; // 'standalone'
  backgroundColor: string;
  themeColor: string;
  categories: string[];
  screenshots: Array<{ src: string; sizes: string; form_factor: string }>;
}

export const PWA_CONFIG: PWAManifest = {
  name: 'Sugar Cube',
  shortName: 'SC',
  description: 'Terminal-first AI coding agent. Check fuel, manage devices, browse marketplace.',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
  startUrl: '/',
  display: 'standalone',
  backgroundColor: '#FFFFFF',
  themeColor: '#000000',
  categories: ['productivity', 'developer-tools'],
  screenshots: [
    { src: '/screenshot-1.png', sizes: '540x720', form_factor: 'narrow' },
    { src: '/screenshot-2.png', sizes: '1280x720', form_factor: 'wide' },
  ],
};

/**
 * PWA pages (offline-enabled)
 */
export const PWA_PAGES = {
  home: {
    title: 'Home',
    offline: true,
    cache: true,
    content: 'Dashboard overview, fuel balance, quick status',
  },
  terminal: {
    title: 'Terminal',
    offline: false, // requires online
    cache: false,
    content: 'Start new AI session (queues offline, syncs when online)',
  },
  history: {
    title: 'History',
    offline: true,
    cache: true,
    content: 'Recent sessions, previous commands, usage',
  },
  devices: {
    title: 'Devices',
    offline: true,
    cache: true,
    content: 'Paired devices, trust scores, revocation links',
  },
  marketplace: {
    title: 'Marketplace',
    offline: false, // requires online
    cache: true, // cached listings
    content: 'Browse SugarHub tools (search offline)',
  },
  settings: {
    title: 'Settings',
    offline: true,
    cache: true,
    content: 'Local preferences, theme, language',
  },
};

/**
 * Service Worker strategy
 */
export const SERVICE_WORKER = {
  version: 'v1',
  cacheStrategy: 'network-first-with-cache-fallback',
  apiCacheTime: 3600, // 1 hour
  staticCacheTime: 86400, // 1 day
  offlinePageRoute: '/offline',
};

/**
 * Notifications (via Telegram bot)
 */
export const NOTIFICATIONS = {
  sessionStart: 'Session started on {{device}}',
  sessionEnd: 'Session ended. Used {{fuel}} fuel.',
  fuelLow: 'Fuel balance low: {{balance}} remaining',
  deviceAdded: 'New device paired: {{device}}',
  paymentSuccessful: 'Payment received. +{{fuel}} fuel',
  errorAlert: 'Error in session: {{error}}',
};
