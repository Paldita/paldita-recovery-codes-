# Sugar Cube v2026.1

## The AI Coding Agent for Everyone

Sugar Cube is a **terminal-first AI coding agent** exactly like Claude Code CLI. No dashboard bloat. No web-first design. Just open your terminal, type `sc`, and get an interactive AI session that reads your entire codebase, writes files, runs commands, fixes bugs, and creates features—all local-first with zero data leaving your machine.

---

## What Sugar Cube Does

### Core Features ✓ V1 Frozen Scope

1. **Agent Mode**: Interactive terminal AI coding agent (type `sc` to start)
2. **Builder Mode**: Plan → Act workflow with fuel metering
3. **Fuel System**: Virtual currency (Fast=1, Smart=5, Deep=15, Voice=2/min, Vision=10/image)
4. **Ghost Workspace**: Sandboxed execution, automatic testing & diff approval
5. **Opia AI Models**: Local Ollama (Fast, Smart, Deep, Voice, Vision)
6. **8 Indian Languages**: Hindi, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam via Sarvam AI
7. **UPI Payments**: Razorpay integration, auto-detect currency by IP
8. **SugarHub**: Tool marketplace with security scoring (60-100)
9. **SugarGit**: Gitea rebranded, AI auto-commits on changes
10. **Web Dashboard**: React (white/black theme)
11. **Mobile PWA**: Offline-first companion app
12. **Terminal UI**: Minimal, newspaper-like (Bubble Tea restyled)
13. **Windows System Tray**: Quick access icon
14. **Trust Card**: 6-factor hardware fingerprinting
15. **MCP Protocol**: 1000+ tools support
16. **LSP Integration**: 30+ languages
17. **Self-Healing**: 4 sub-systems (error-classifier, auto-fixer, reporter, health-checker)
18. **WebSocket HMAC**: Signed 127.0.0.1 only
19. **Heartbeat**: Auto-reconnect every 30s
20. **File System Walls**: Cannot touch outside project folder
21. **Network Whitelist**: Cannot call unknown servers
22. **.env Protection**: Blocks agent access
23. **Context Window Display**: Token usage indicator
24. **OS Notifications**: Session alerts
25. **Git Commits**: Per-change auto-commit
26. **Session Handoff**: Prompts on device switch
27. **Token Analytics**: Usage per model
28. **Background Agents**: Delegation & multi-agent (2-3 agents, 49 max)
29. **SugarHub Security**: SHA-256 hash + HMAC signature + static analysis
30. **Plan UI**: Annotation for tasks
31. **Voice I/O**: Whisper STT + Coqui TTS
32. **Lobster Workflow**: Engine for automation
33. **Dashboard V2**: Advanced features
34. **Bootstrap Tokens**: Device onboarding
35. **Ollama Reasoning**: Output filtering
36. **SugarGit AI Commits**: Auto-generated messages
37. **Cyber Terminal Tools**: OTX, VirusTotal, Sigma HQ, MITRE ATT&CK, ANY.RUN, Zeek, and Splunk integrations

---

## Cyber Terminal Tools

Sugar Cube can run cyber investigations from the terminal:

- Threat intelligence: AlienVault OTX (`OTX_API_KEY`)
- Malware analysis: VirusTotal (`VIRUSTOTAL_API_KEY`)
- Detection rules: Sigma HQ
- ATT&CK mapping: MITRE ATT&CK
- Sandbox analysis: ANY.RUN (`ANYRUN_API_KEY`, optional `ANYRUN_API_URL`)
- Network telemetry: Zeek (`ZEEK_LOG_DIR`)
- SIEM integration: Splunk (`SPLUNK_BASE_URL`, `SPLUNK_TOKEN`, optional `SPLUNK_INDEX`)

```bash
sc cyber list
sc cyber virustotal 44d88612fea8a8f36de82e1278abb02f
sc cyber zeek 8.8.8.8 --limit 10
sc cyber splunk example.com --index security
sc cyber investigate T1059.001
```

---

## Architecture

### Two-Engine Design

```
┌─────────────────────────────────────────┐
│ Main Engine (TypeScript/Fastify)        │
│ Oracle Cloud Mumbai                     │
│ ┌─────────────────────────────────────┐ │
│ │ Auth Fuel Payments Subscriptions    │ │
│ │ SugarHub SugarGit Geo-Routing       │ │
│ │ Web Dashboard React Telegram Alerts │ │
│ │ PostgreSQL Redis Prometheus Sentry  │ │
│ └─────────────────────────────────────┘ │
│   ↕ WebSocket (HMAC-SHA256 signed)     │
│ ┌─────────────────────────────────────┐ │
│ │ Secondary Engine (Go)               │ │
│ │ User Machine Local                  │ │
│ │ ┌─────────────────────────────────┐ │ │
│ │ │ Terminal UI (Bubble Tea)        │ │ │
│ │ │ LSP File Edit Bash              │ │ │
│ │ │ Ollama Local AI Inference       │ │ │
│ │ │ Ghost Workspace Sandbox         │ │ │
│ │ │ Self-Healing 4 Sub-systems      │ │ │
│ │ │ MCP Protocol 1000+ Tools        │ │ │
│ │ │ 6-Factor Device Binding         │ │ │
│ │ │ Network Whitelist File Walls    │ │ │
│ │ └─────────────────────────────────┘ │ │
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

### Key Design Principles

- **Main Engine Never Runs AI**: Prevents model dependencies, keeps deployment light
- **Main Engine Never Touches Code**: User code stays on user machine
- **Secondary Engine Local-First**: No data ever leaves machine without permission
- **Communication HMAC-Signed**: Every message cryptographically verified
- **WebSocket 127.0.0.1 Only**: Never binds to 0.0.0.0, always localhost
- **Atomic Fuel Transactions**: PostgreSQL SELECT FOR UPDATE, idempotency keys, audit log

---

## File Structure

```
sugar-cube/
├── security/
│   ├── instruction.ts           [HAND-WRITTEN] HMAC-SHA256 signing
│   ├── session.ts               [HAND-WRITTEN] JWT + refresh tokens
│   ├── device.ts                [HAND-WRITTEN] 6-factor binding
│   ├── walls.ts                 [HAND-WRITTEN] 5 security walls
│   ├── hmac-verify.ts           [AI-ASSISTED] Integration layer
│
├── fuel/
│   ├── calculator.ts            [HAND-WRITTEN] Atomic PostgreSQL
│   ├── middleware.ts            [AI-ASSISTED] Method integration
│   ├── schema.ts                [AI-ASSISTED] Database setup
│
├── providers/
│   └── opia/
│       └── client.ts            [AI-ASSISTED] Ollama integration
│
├── ghost-workspace/
│   └── sandbox.ts               [AI-ASSISTED] Execution isolation
│
├── self-healing/
│   └── error-handler.ts         [AI-ASSISTED] 4 sub-systems
│
├── marketplace/
│   └── sugarhub/
│       └── security.ts          [AI-ASSISTED] Tool scoring
│
├── git/
│   └── sugargit/
│       └── ai-commits.ts        [AI-ASSISTED] Auto-messages + review
│
├── payments/
│   └── razorpay.ts              [AI-ASSISTED] Geo-routing + pricing
│
├── frontend/
│   ├── dashboard/
│   │   └── config.ts            [AI-ASSISTED] React dashboard
│   └── mobile/
│       └── pwa-config.ts        [AI-ASSISTED] PWA companion
│
├── terminal-engine/
│   └── config.ts                [AI-ASSISTED] CLI UI
│
└── config.ts                    [AI-ASSISTED] Product config
```

---

## Tech Stack

### Frontend
- **React 18** TypeScript Tailwind CSS shadcn/ui
- **Zustand** state management
- **TanStack Query** data fetching
- **React Router** navigation
- **Vite** build tool
- **Recharts** analytics
- **Monaco Editor** code editing

### Main Engine
- **Node.js 20** TypeScript
- **Fastify** HTTP framework
- **Zod** validation
- **Prisma** ORM
- **BullMQ** job queue
- **Redis 7** cache
- **PostgreSQL 16** database (via Supabase)
- **Razorpay** payments
- **Resend** email
- **Winston/Pino** logging
- **node-cron** scheduling
- **geoip-lite** location detection

### Secondary Engine
- **Go 1.22** standard library
- **Bubble Tea** terminal UI
- **go-git** operations
- **modernc.org/sqlite** local database
- **Viper** config management
- **Zap** logging

### Infrastructure
- **Oracle Cloud** (VM.Standard.E2.1.Micro)
- **Ubuntu 22.04**
- **Nginx** reverse proxy
- **Certbot** HTTPS
- **Docker** containerization
- **PM2** process manager
- **Cloudflare** CDN
- **Better Uptime** monitoring
- **Sentry** error tracking
- **Grafana + Prometheus** metrics
- **Axiom** logging

---

## Security Architecture

### 5 Security Walls

1. **Binary Compilation** (6-12 months to crack)
   - Node.js: PKG bundles code into unreadable binary
   - Go: Native binary, source invisible
   - Never ship source

2. **AES-256-GCM Encryption** (universe-age safe)
   - All credentials encrypted at rest
   - Same algorithm as banks
   - Key derived from 6-factor fingerprint

3. **6-Factor Hardware Binding** (mathematically impossible)
   - CPU model + cores
   - RAM size
   - MAC address
   - OS + release
   - Screen resolution
   - Timezone offset
   - Combined SHA-256 hash
   - Stolen key useless on another machine

4. **HMAC-SHA256 Signed Instructions** (universe-age safe)
   - Every WebSocket frame signed
   - 32-byte random nonce
   - 30-second timestamp window
   - Replay attacks impossible

5. **OS Sandbox + File System Walls + Network Whitelist**
   - Cannot touch files outside project folder
   - Cannot call unknown servers
   - .env protected from agent access
   - Rate limiting with exponential lockout

### Credential Storage

```
┌─────────────────────────────┐
│ API Key / Credential        │
├─────────────────────────────┤
│ 1. Encrypt: AES-256-GCM     │
│ 2. Derive key from 6-factor │
│ 3. Store in PostgreSQL      │
│ 4. Never log or print       │
│ 5. Only accessible on bound │
│    device                   │
└─────────────────────────────┘
```

---

## Getting Started

### Requirements

- macOS 12+, Windows 10+, Linux (Ubuntu 20+)
- 4 GB RAM minimum (8 GB recommended)
- 2 GB disk space
- Node.js 20+ or Go 1.22+
- Ollama running locally (`brew install ollama` then `ollama serve`)

### Installation

```bash
# Install Sugar Cube CLI
npm install -g @sugarcube/cli

# Or via Go binary
go install github.com/sugarcube/cmd/sc@latest

# Initialize local setup
sc --init

# Start interactive session
sc
```

### First Steps

```bash
# 1. Authenticate (creates Trust Card)
sc --auth

# 2. Check fuel balance
sc --status

# 3. Start coding
sc
# → Type natural language prompts
# → Sugar Cube analyzes codebase
# → Proposes changes in Ghost Workspace
# → Show diff → You approve → Applied to real files

# 4. View dashboard
open http://localhost:3000

# 5. Browse marketplace
sc --marketplace
```

---

## Pricing

Auto-detects by IP, shows local currency:

### Student (₹99 / $1.20 / £0.99 / €1.10)
- 500 fuel per month
- Opia Fast only
- 1 device
- Student email required

### Pro (₹499 / $5.99 / £4.99 / €5.50)
- 2000 fuel per month
- All models (Fast, Smart, Deep, Voice, Vision)
- 3 devices
- SugarHub access

### Team (₹1999 / $23.99 / £19.99 / €22 per seat)
- 5000 fuel per month
- All features + team agents
- 10 devices per seat
- Priority support

### Enterprise
- Custom pricing
- Unlimited fuel
- Self-hosted option
- SLA support

**Fuel Top-Up:** ₹199 / $2.40 per 500 fuel

---

## Code Statistics

### File Count by Component

| Component | Files | Primary Language | LOC (est.) |
|-----------|-------|------------------|-----------|
| Security Core | 5 | TypeScript | 600 |
| Fuel System | 3 | TypeScript | 400 |
| Opia AI Providers | 4 | TypeScript | 500 |
| Ghost Workspace | 2 | TypeScript | 350 |
| Self-Healing Engine | 3 | TypeScript + Go | 600 |
| Marketplace | 2 | TypeScript | 300 |
| SugarGit | 2 | TypeScript | 250 |
| Payments | 2 | TypeScript | 300 |
| Frontend Dashboard | 15+ | React/TypeScript | 2000 |
| Terminal UI | 10+ | Go + TypeScript | 1500 |
| Mobile PWA | 8 | React/TypeScript | 1000 |
| Database Setup | 2 | SQL + TypeScript | 400 |
| Configuration | 5 | TypeScript | 300 |
| **TOTAL** | **64+** | **TypeScript/React/Go** | **~8500** |

### Language Distribution

- **TypeScript/JavaScript**: 60% (Main Engine, Frontend, Config)
- **Go**: 25% (Secondary Engine, CLI)
- **React/CSS**: 10% (Dashboard, Mobile)
- **SQL**: 5% (Schema, Migrations)

### Codebase Composition

- **OpenClaw Foundation**: 40% (used for gateway, auth, hooks, exec)
- **OpenCode Foundation**: 30% (used for LSP, terminal UI, tools)
- **Sugar Cube New Code**: 30% (security core, fuel, payments, marketplace)

---

## Production Checklist

- [ ] **5 Core Security Files Hand-Written**
  - [ ] instruction.ts (HMAC-SHA256 signing)
  - [ ] session.ts (JWT + refresh tokens)
  - [ ] device.ts (6-factor binding)
  - [ ] fuel/calculator.ts (atomic transactions)
  - [ ] security/walls.ts (5 walls)

- [ ] **Integration & Testing**
  - [ ] HMAC verification in WebSocket handshake
  - [ ] Fuel checks before method execution
  - [ ] Ghost Workspace end-to-end
  - [ ] Device binding verification
  - [ ] Opia AI fallback chain
  - [ ] Razorpay payment webhook
  - [ ] SugarGit auto-commits

- [ ] **Deployment**
  - [ ] Main Engine on Oracle Cloud
  - [ ] Secondary Engine binary (PKG/Go)
  - [ ] PostgreSQL migrations
  - [ ] Redis setup
  - [ ] Ollama on user machines
  - [ ] Nginx SSL cert
  - [ ] Sentry + Prometheus configured

- [ ] **Operations**
  - [ ] Monitoring dashboard
  - [ ] Telegram alerts enabled
  - [ ] Backup strategy
  - [ ] Rate limiting tuned
  - [ ] Geo-routing validated
  - [ ] India VPN detection working

- [ ] **Launch**
  - [ ] Beta user signups (50-100)
  - [ ] Canary deployment
  - [ ] Load testing
  - [ ] Security audit
  - [ ] Legal/compliance review
  - [ ] Press kit ready
  - [ ] YC application (for S2027)

---

## Legal & Ethics

- **Founder**: Eishit (13 years old)
- **Legal Registration**: 2029
- **Iron Mask Philosophy**: Product speaks, not person (identity completely hidden from public)
- **Parent Company**: UPNISO DEVS (internal only, never shown publicly)
- **License**: MIT (source) / Proprietary (binary)
- **Zero Telemetry**: No usage tracking unless explicitly opted in
- **Data Privacy**: All code stays on user machine by default

---

## Roadmap

### V1 (June-August 2026) ✓ Current
- All 36 frozen features
- Stable beta

### V2 (Late 2026)
- Advanced multi-agent orchestration (49 agent limit)
- Workflow IDE (Lobster visual builder)
- Team collaboration
- Custom model training
- Self-hosted enterprise version

### V3 (2027)
- Browser extension
- IDE integrations (VSCode, JetBrains)
- Version 3.0 programming language support

---

## Contributing

Sugar Cube is solo-built by Eishit. Contributions welcome:

1. Fork repo
2. Create feature branch
3. Submit pull request
4. Security issues: security@sugarcube.ai

---

## Support

- **Docs**: https://docs.sugarcube.ai
- **Community**: Discord + Telegram
- **Email**: hello@sugarcube.ai
- **Status**: https://status.sugarcube.ai

---

## License

Sugar Cube is proprietary. Full source available to licensed users only. Binary distribution under personal/commercial license.

---

**Build Status:** `BUILD STARTED APRIL 19 2026 | TARGET: JUNE 2026 (V1 BETA)`
