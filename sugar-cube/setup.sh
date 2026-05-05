#!/usr/bin/env bash
# Initialize Sugar Cube production environment

set -e

echo "🚀 Sugar Cube v2026.1 Production Setup"

# =============================================================================
# Prerequisites Check
# =============================================================================
echo "Checking prerequisites..."

command -v node >/dev/null 2>&1 || { echo "❌ Node.js not found"; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "❌ NPM not found"; exit 1; }
command -v go >/dev/null 2>&1 || { echo "❌ Go not found"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "❌ Docker not found"; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "❌ PostgreSQL client not found"; exit 1; }

echo "✓ All prerequisites met"

# =============================================================================
# Environment Setup
# =============================================================================
echo "Setting up environment..."

if [ ! -f .env.local ]; then
  cp .env.template .env.local
  echo "⚠️  Created .env.local from template - EDIT WITH YOUR SECRETS"
  exit 1
fi

# =============================================================================
# Database Setup
# =============================================================================
echo "Setting up PostgreSQL..."

psql "$DATABASE_URL" < fuel/schema.ts || echo "⚠️  Database already initialized"

# =============================================================================
# Redis Setup
# =============================================================================
echo "Setting up Redis..."

redis-cli -u "$REDIS_URL" PING >/dev/null 2>&1 || echo "⚠️  Redis not reachable"

# =============================================================================
# Ollama Check
# =============================================================================
echo "Checking Ollama..."

curl -s http://localhost:11434/api/tags >/dev/null 2>&1 || \
  echo "⚠️  Ollama not running. Start with: ollama serve"

# =============================================================================
# Build
# =============================================================================
echo "Building project..."

npm install
npm run build

# =============================================================================
# Security Verification
# =============================================================================
echo "Verifying security..."

# Check 5 core security files exist
for file in security/instruction.ts security/session.ts security/device.ts security/walls.ts fuel/calculator.ts; do
  if [ ! -f "$file" ]; then
    echo "❌ Missing critical file: $file"
    exit 1
  fi
done

echo "✓ All security files present"

# =============================================================================
# Ready
# =============================================================================
echo ""
echo "✅ Sugar Cube Production Setup Complete"
echo ""
echo "🚀 Start with:"
echo "   npm run dev              # Development"
echo "   npm run start            # Production"
echo "   npm run migrate:prod     # Database migration"
echo ""
echo "📋 Next steps:"
echo "   1. Edit .env.local with your secrets"
echo "   2. Run: npm run migrate:prod"
echo "   3. Run: npm run start"
echo "   4. Check http://127.0.0.1:3000/health"
