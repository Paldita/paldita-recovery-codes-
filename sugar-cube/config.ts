/**
 * SUGAR CUBE v2026.1
 * Global Terminal-First AI Coding Agent
 * 
 * Configuration: Main Engine + Secondary Engine + Security Core
 */

export const SUGAR_CUBE_CONFIG = {
  // Product Identity
  product: {
    name: 'Sugar Cube',
    version: '2026.1',
    founder: 'Eishit',
    founded: '2029',
    philosophy: 'Iron mask - product speaks, not person',
    parentCompany: 'UPNISO DEVS (internal only)',
    subsidiaries: ['Opia AI', 'SugarHub', 'SugarGit'],
  },

  // Main Engine (TypeScript/Fastify on Oracle Cloud Mumbai)
  mainEngine: {
    name: 'Main Engine',
    runtime: 'Node.js 20 TypeScript',
    framework: 'Fastify',
    database: 'PostgreSQL 16',
    cache: 'Redis 7',
    features: [
      'Authentication & device registration',
      'Fuel transactions & rate limiting',
      'Razorpay UPI payments',
      'Subscription management',
      'SugarHub backend',
      'SugarGit Gitea rebranded',
      'India geo-routing (Secret Gate)',
      'Opia AI API gateway',
      'Web dashboard React',
      'Mobile PWA',
      'Telegram alerts',
      'Prometheus metrics',
      'Sentry error tracking',
    ],
    binding: '127.0.0.1 only (never 0.0.0.0)',
    responsibilities: [
      'Auth sessions device registration',
      'Fuel metering atomic PostgreSQL',
      'Payments Razorpay UPI subscription',
      'Rate limiting geographic routing',
      'Logging monitoring metrics',
    ],
    avoidances: [
      'Never runs AI models',
      'Never touches user code files',
      'Never stores credentials plaintext',
    ],
  },

  // Secondary Engine (Go on user machine)
  secondaryEngine: {
    name: 'Secondary Engine',
    runtime: 'Go 1.22',
    foundation: 'OpenCode internal folder',
    binding: '127.0.0.1 only (never 0.0.0.0)',
    features: [
      'Terminal UI (Bubble Tea white/black theme)',
      'LSP 30+ languages',
      'File read/write/edit',
      'Bash execution',
      'Grep + glob tools',
      'Ollama local AI runner',
      'Ghost Workspace sandbox',
      'MCP protocol 1000+ tools',
      'SQLite local database',
      'Local git operations',
      'Self-healing 4 sub-systems',
      'Heartbeat to Main Engine 30s',
      'Device fingerprint file system walls',
      'Network whitelist .env protection',
    ],
    responsibilities: [
      'Terminal UI execution',
      'Local file operations',
      'AI model inference via Ollama',
      'Ghost Workspace sandboxing',
      'System health monitoring',
    ],
    avoidances: [
      'Never handles payments',
      'Never handles subscriptions',
      'Never stores credentials',
      'Never touches files outside project',
      'Never calls unknown servers',
    ],
  },

  // Communication Protocol
  communication: {
    protocol: 'WebSocket',
    binding: '127.0.0.1:8080 (never 0.0.0.0)',
    authentication: 'HMAC-SHA256 signed instructions',
    nonce: '32-byte random hex per message',
    timestamp: 'Unix milliseconds, 30-second window',
    rateLimit: 'Exponential lockout after 10 failures',
    idempotency: 'Idempotency keys prevent double-charge',
  },

  // Opia AI Models (local Ollama localhost:11434)
  opiaAi: {
    fast: {
      name: 'Opia Fast',
      model: 'Phi-4 or Mistral 7B',
      responseTime: '0.3-0.5 seconds',
      fuelCost: 1,
      contextWindow: 2048,
      usage: '95% of users by design',
    },
    smart: {
      name: 'Opia Smart',
      model: 'Qwen 2.5 Coder 32B',
      responseTime: '2-4 seconds',
      fuelCost: 5,
      contextWindow: 32768,
    },
    deep: {
      name: 'Opia Deep',
      model: 'Deepseek V3 or Llama 70B',
      responseTime: '5-10 seconds',
      fuelCost: 15,
      contextWindow: 131072,
    },
    voice: {
      name: 'Opia Voice',
      model: 'Whisper STT + Coqui TTS local',
      fuelCost: 2, // per minute
    },
    vision: {
      name: 'Opia Vision',
      model: 'LLaVA 1.6 local',
      fuelCost: 10, // per image
    },
  },

  // Fuel System
  fuel: {
    costsFast: 1,
    costsSmart: 5,
    costsDeep: 15,
    costsVoice: 2, // per minute
    costsVision: 10, // per image
    costsGit: 0, // free always
    pattern: 'RESERVE -> JOB RUNS -> COMMIT or RELEASE (refund)',
    storage: 'PostgreSQL SELECT FOR UPDATE NOWAIT atomic',
    idempotency: 'Idempotency keys prevent double charging',
    audit: 'Permanent append-only log, never DELETE',
  },

  // 5 Security Walls
  securityWalls: {
    wall1: 'Binary compilation (PKG/Go binary, 6-12 months to crack)',
    wall2: 'AES-256-GCM encryption (like banks, universe-age safe)',
    wall3: '6-factor hardware binding (CPU+RAM+MAC+OS+screen+tz)',
    wall4: 'HMAC-SHA256 signed instructions (replay-protected)',
    wall5: 'OS sandbox + file system walls + network whitelist',
  },

  // Pricing (auto-detect by IP)
  pricing: {
    student: {
      fuel: 500,
      usd: 1.2,
      inr: 99,
      gbp: 0.99,
      eur: 1.1,
      devices: 1,
      features: 'Opia Fast only',
    },
    pro: {
      fuel: 2000,
      usd: 5.99,
      inr: 499,
      gbp: 4.99,
      eur: 5.5,
      devices: 3,
      features: 'All models + Voice + Vision',
    },
    team: {
      fuel: 5000,
      usd: 23.99,
      inr: 1999,
      gbp: 19.99,
      eur: 22,
      devices: 10,
      features: 'All features + multi-agent',
    },
    enterprise: {
      fuel: -1, // unlimited
      usd: -1, // custom
      devices: -1,
      features: 'Custom pricing + self-hosted',
    },
  },

  // Languages & Localization
  languages: {
    english: 'default',
    hindi: 'via Sarvam AI',
    tamil: 'via Sarvam AI',
    telugu: 'via Sarvam AI',
    bengali: 'via Sarvam AI',
    marathi: 'via Sarvam AI',
    gujarati: 'via Sarvam AI',
    kannada: 'via Sarvam AI',
    malayalam: 'via Sarvam AI',
  },

  // Timeline
  timeline: {
    bestCase: 'June 2026',
    realistic: 'July 2026',
    worstCase: 'August 2026',
    hoursAvailable: '495 hours (9 weeks at 55h/week)',
    ycTarget: 'S2027 batch (March 2027) with V1+V2 + real users + real revenue',
    ycOdds: '40-50 percent',
  },

  // Monitoring Stack
  monitoring: {
    uptime: 'Better Uptime',
    errors: 'Sentry',
    metrics: 'Prometheus + Grafana',
    logs: 'Axiom free tier',
    alerts: 'Telegram bot',
  },
};

export default SUGAR_CUBE_CONFIG;
