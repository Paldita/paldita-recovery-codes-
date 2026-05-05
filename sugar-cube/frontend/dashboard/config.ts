/**
 * React Dashboard Configuration
 * White/black theme, minimal design like early Apple
 * Features: auth, fuel management, device management, marketplace, settings
 */

export interface DashboardLayout {
  sidebar: {
    logo: string; // Sugar Cube
    nav: string[];
    user: { name: string; avatar: string };
  };
  main: {
    title: string;
    content: string;
  };
}

export const DASHBOARD_PAGES = {
  overview: {
    title: 'Overview',
    path: '/dashboard',
    icon: 'home',
    sections: ['Fuel Balance', 'Recent Activity', 'Model Stats', 'Quota Usage'],
  },
  models: {
    title: 'Models',
    path: '/dashboard/models',
    icon: 'cpu',
    features: ['Select model', 'View capabilities', 'Usage history'],
  },
  devices: {
    title: 'Devices',
    path: '/dashboard/devices',
    icon: 'smartphone',
    features: ['Trust Card', '6-factor fingerprint', 'Device management', 'Remote revocation'],
  },
  marketplace: {
    title: 'SugarHub',
    path: '/dashboard/marketplace',
    icon: 'package',
    features: ['Browse tools', 'Security scoring', 'Install/publish', 'Ratings'],
  },
  git: {
    title: 'SugarGit',
    path: '/dashboard/git',
    icon: 'git-branch',
    features: ['Repositories', 'Auto-commits', 'AI code review', 'Rollback'],
  },
  billing: {
    title: 'Billing',
    path: '/dashboard/billing',
    icon: 'credit-card',
    features: ['Current plan', 'Fuel top-up', 'Payment history', 'Invoices'],
  },
  settings: {
    title: 'Settings',
    path: '/dashboard/settings',
    icon: 'settings',
    features: ['Account', 'Privacy', 'Notifications', 'Integrations'],
  },
};

export const DASHBOARD_COLOR_SCHEME = {
  primary: '#000000',
  secondary: '#FFFFFF',
  accent: '#D3D3D3',
  success: '#000000', // bold black
  error: '#FF0000',
  warning: '#FFA500',
  text: '#000000',
  background: '#FFFFFF',
  border: '#E0E0E0',
};

/**
 * React component placeholders
 */
export const COMPONENTS = {
  Navigation: 'Navigate between dashboard sections',
  FuelDisplay: 'Show current balance, history, and purchase options',
  ModelSelector: 'Choose between Fast/Smart/Deep with costs',
  DeviceManager: 'List paired devices, trust scores, remove',
  ActivityFeed: 'Show recent API calls, token usage, errors',
  CodeEditor: 'Monaco editor for file editing (not primary use)',
};
