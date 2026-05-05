A+ Local Stack - Developer Instructions

Prereqs
- Docker Desktop installed and running
- Node.js v18+ and npm
- (Optional) Ollama installed and models pulled for local model use

1) Start local infra

```bash
# from project root
docker compose -f docker-compose.dev.yml up -d
```

2) Apply DB migration

```bash
# run inside Postgres container
docker exec -it sugar-postgres psql -U sugar -d sugarcube -f /workspace/migrations/001_create_memory.sql
```

Note: If you mounted the repo into the container, adjust path. Alternatively copy the SQL and run with psql locally.

3) PowerShell users: allow npm scripts once

```powershell
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
# restart terminal
```

4) Install Node deps

```bash
npm install
```

5) Set environment variables (use .env or export)

```bash
cp .env.example .env
# edit .env to match your setup
```

6) Start CLI (ts-node)

```bash
npx ts-node sugar-cube/cli.ts
# or build and run compiled node
npm run build
node dist/cli.js
```

7) Test flow
- In the interactive CLI run:
  > create express server
- Repeat with: improve it, debug it
- Verify responses include previous context (memory) and memory table has entries

Troubleshooting
- If `npm install` blocked due to execution policy, run in WSL or enable RemoteSigned as above.
- If Ollama not installed, system will still run using remote provider if configured in `.env`.

Files added
- `docker-compose.dev.yml` - local Postgres + Redis
- `migrations/001_create_memory.sql` - DB migration to create `memory_entries`
- `sugar-cube/memory/index.ts` - simple pg-backed memory store
- `.env.example` - sample env variables
- `README-dev.md` - this guide

Next steps (optional)
- Add pgvector + embedding generation for semantic search
- Add DB migration runner and Docker volume mount for migrations

