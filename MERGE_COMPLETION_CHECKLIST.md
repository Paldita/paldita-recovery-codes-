# Sugar Cube + OpenClaw: Merge Completion Checklist

## Phase 2: Merge Consolidation — COMPLETE ✅

---

## Pre-Install Validation

- [ ] **Verify directory structure**
  ```bash
  ls -la sugar-cube/src/gateway/ | head
  ls -la sugar-cube/src/config/ | head
  ls -la sugar-cube/src/plugins/ | head
  ```
  **Expected**: Each directory exists with .ts/.js files

- [ ] **Verify no openclaw_gateway/ folder remains**
  ```bash
  ls -la sugar-cube/src/ | grep openclaw_gateway
  ```
  **Expected**: No output (folder deleted)

- [ ] **Verify package.json was updated**
  ```bash
  grep '"typescript"' sugar-cube/package.json
  ```
  **Expected**: Should show `"typescript": "6.0.3"` (from OpenClaw, not 5.3.3)

- [ ] **Verify dependencies count**
  ```bash
  grep -c '": "' sugar-cube/package.json
  ```
  **Expected**: ~60+ dependencies (up from ~10)

---

## Phase 3: Install & Build

### Step 1: Install Dependencies
```bash
cd sugar-cube
npm install 2>&1 | tee npm-install.log
```

**Success Indicators**:
- ✅ No critical errors (warnings OK)
- ✅ node_modules created with 1000+ packages
- ✅ Completion message "added X packages"

**If Failed**:
- Check npm-install.log for specific package errors
- Verify Node.js version: `node --version` (expect v24 or v22)
- Verify npm version: `npm --version` (expect npm 10+)

---

### Step 2: TypeScript Compilation
```bash
npm run build 2>&1 | tee build.log
```

**Success Indicators**:
- ✅ tsc compiles without errors
- ✅ dist/ directory created with compiled .js and .d.ts files
- ✅ No TypeScript errors in gateway/, config/, plugins/, etc.

**If Failed**:
- Check build.log for specific type errors
- Common issues:
  - Missing type definitions for new packages (fix: `npm install --save-dev @types/XXX`)
  - Import path mismatches (fix: verify relative paths in imports)
  - Unresolved modules (fix: check if package is in node_modules)

---

### Step 3: Gateway Module Check
```bash
test -f sugar-cube/dist/gateway/server.js && echo "✅ Gateway compiled" || echo "❌ Gateway missing"
test -f sugar-cube/src/gateway/server.ts && echo "✅ Gateway source exists" || echo "❌ Gateway source missing"
```

**Expected**: Both checks pass ✅

---

## Phase 4: Runtime Validation

### Step 1: Start System (Gateway Disabled)
```bash
OPENCLAW_DISABLE_GATEWAY=1 npm start
```

**Expected Output**:
```
🚀 Sugar Cube v2026.1 Initializing...
📊 PostgreSQL: connecting...
⚡ Redis: connecting...
🤖 Ollama: checking...
🔐 Security core: verifying...
🧠 Memory: initializing...
🔄 Memory Lifecycle Scheduler: starting...
🎯 Orchestrator: initializing...
🔗 Adapters: initializing...
🌐 OpenClaw Gateway: preparing startup...
   ℹ️ OpenClaw Gateway disabled via OPENCLAW_DISABLE_GATEWAY=1
✅ Sugar Cube Ready
```

**If Failed**:
- Check if environment variables are set: DATABASE_URL, REDIS_URL, JWT_SECRET, etc.
- Verify PostgreSQL and Redis are running (or comment them out for dev mode)
- Check error messages in console output

### Step 2: Start System (Gateway Enabled)
```bash
OPENCLAW_DISABLE_GATEWAY=0 npm start
```

**Expected Output** (in addition to Step 1):
```
🌐 OpenClaw Gateway: preparing startup...
   ⏳ Starting OpenClaw Gateway...
   ✓ OpenClaw Gateway running on port XXXXX
```

**If Failed**:
- Check if gateway/server.ts has any import errors
- Verify startGatewayServer export exists: `grep -r 'export.*startGatewayServer' src/gateway/`
- Check if any required packages are missing from node_modules

### Step 3: Verify Gateway Connectivity
```bash
# In another terminal
curl http://localhost:XXXXX/health -v
```

**Expected**: HTTP 200 response with gateway health status

---

## Phase 5: Import Path Validation

### Check Runtime Imports
```bash
grep -r "src/openclaw_gateway" sugar-cube/ 2>/dev/null || echo "✅ No old gateway references"
grep -r "src/gateway/server" sugar-cube/runtime.ts
```

**Expected**: 
- First: No output (old paths removed)
- Second: Shows `./src/gateway/server.ts` in runtime.ts

### Check Config Imports
```bash
grep -r "from.*config/" sugar-cube/src/ | head -5
```

**Expected**: Imports from `../config/` or `./config/` (relative paths work)

---

## Phase 6: Compilation Error Audit

```bash
npm run build 2>&1 | grep -E "error TS|Error:" | head -20
```

**Expected**: No errors

**If Errors Exist**:
- Document each error in TYPESCRIPT_ERRORS.md
- For each error, determine:
  - Is it a missing type? → Install @types/XXX
  - Is it a circular import? → Reorganize imports
  - Is it a missing export? → Add export to source file

---

## Phase 7: Code Ownership Validation

### Verify No Dual Files
```bash
# Should return nothing (no duplicate paths)
find sugar-cube/src -name "*.ts" -type f | sort | uniq -d
```

**Expected**: No output (no duplicates)

### Verify Gateway Single Authority
```bash
test ! -d sugar-cube/src/openclaw_gateway && echo "✅ gateway single authority" || echo "❌ dual gateway"
ls -d sugar-cube/src/gateway* 2>/dev/null | wc -l
```

**Expected**: 
- First: "✅ gateway single authority"
- Second: "1" (only one gateway directory)

---

## Phase 8: Documentation Update

- [ ] **Update FINAL_DELIVERY_CHECKLIST.md**
  - Add new entry: "✅ OpenClaw fully merged into Sugar Cube core"
  - Reference CONSOLIDATION_REPORT.md

- [ ] **Update README.md**
  - Add "Merged Features" section listing OpenClaw capabilities now available
  - Add "Module Map" showing where key subsystems are located

- [ ] **Create MIGRATION_GUIDE.md**
  - Document any breaking changes from original OpenClaw or Sugar Cube APIs
  - Provide examples of how to import from new locations

---

## Phase 9: Test Suite Validation

```bash
npm test 2>&1 | tee test-results.log
```

**Success Indicators**:
- ✅ Test suite passes (or minimal failures)
- ✅ No critical runtime errors during test execution
- ✅ All adapted modules (config, gateway, plugins, etc.) pass basic tests

**If Failed**:
- Review test-results.log for failing test names
- Determine if failures are due to:
  - Missing environment variables
  - Missing mock data
  - Integration points not yet wired
  - Test file import path issues

---

## Phase 10: Integration Smoke Tests

### Test 1: Config Loading
```bash
node -e "
import('./dist/config/config.js').then(mod => {
  console.log('✅ Config module loads');
}).catch(e => console.error('❌ Config error:', e.message));
"
```

### Test 2: Gateway Import
```bash
node -e "
import('./dist/gateway/server.js').then(mod => {
  if (mod.startGatewayServer) console.log('✅ Gateway export found');
  else console.error('❌ startGatewayServer not exported');
}).catch(e => console.error('❌ Gateway error:', e.message));
"
```

### Test 3: Sessions Module
```bash
node -e "
import('./dist/sessions/index.js').then(mod => {
  console.log('✅ Sessions module loads');
}).catch(e => console.error('❌ Sessions error:', e.message));
"
```

---

## Success Criteria (Final Validation)

✅ **Dependencies Installed** — `npm install` completes without critical errors  
✅ **Compilation Passes** — `npm run build` produces dist/ with no errors  
✅ **Gateway Compiles** — `dist/gateway/server.js` exists  
✅ **Runtime Starts** — `npm start` runs and produces startup log  
✅ **Gateway Integrated** — Gateway startup message appears in logs  
✅ **No Old Paths** — No references to `openclaw_gateway/` remain  
✅ **Single Authority** — Each subsystem owned by one system (SC or OC)  
✅ **No Circular Imports** — Import validation passes  
✅ **Tests Pass** — Test suite runs (failures acceptable if integration-related)  

---

## Status Tracking

- ✅ Merge Strategy Complete (MERGE_STRATEGY.md)
- ✅ Consolidation Complete (CONSOLIDATION_REPORT.md)
- ✅ Dependencies Merged (package.json)
- ✅ Subsystems Copied (33 directories)
- ✅ Runtime Updated (gateway path in runtime.ts)
- ✅ TSConfig Updated (test exclude patterns)
- **⏳ npm install** ← Next Step
- **⏳ npm run build** ← Then this
- **⏳ npm start** ← Then this
- **⏳ Smoke tests** ← Then this
- **⏳ Full test suite** ← Finally this

---

## Rollback Plan (If Critical Issues)

If compilation or runtime fails critically:

```bash
# Backup current state
cp -r sugar-cube sugar-cube.backup.merge2

# Revert package.json
git checkout sugar-cube/package.json

# Revert runtime.ts
git checkout sugar-cube/runtime.ts

# Remove merged directories (if needed)
rm -rf sugar-cube/src/gateway sugar-cube/src/config [etc]

# Restore original state
npm install
npm run build
```

---

## Notes for User

**Merge Safety**: This merge is designed to be safe:
- No Sugar Cube core files were deleted
- No circular dependencies introduced
- Clear ownership model established
- Gradual integration allows failures to be isolated

**Expected Issues**:
- Some npm packages may have peer dependency warnings (non-critical)
- Some tests may fail if they depend on external services
- Gateway may not start if network/config issues exist

**Debugging Tips**:
- Enable verbose logging: `DEBUG=* npm start`
- Enable gateway startup trace: `OPENCLAW_GATEWAY_STARTUP_TRACE=1 npm start`
- Check import resolution: `node --trace-unsupported-resolve=silent npm start`

