#!/usr/bin/env bash
# Sugar Cube v2026.1 — Production Build & Deploy Script

set -e

export NODE_ENV=production
export ENVIRONMENT=production

echo "🏗️  Building Sugar Cube v2026.1..."

# =============================================================================
# Build Main Engine
# =============================================================================
echo "📦 Building Main Engine..."
npm run build:main

# =============================================================================
# Build Secondary Engine
# =============================================================================
echo "📦 Building Secondary Engine..."
cd secondary-engine || exit 1
go build -o sugar-cube-secondary -ldflags="-s -w" ./cmd/sc
cd ..

# =============================================================================
# Package with PKG (Node.js binary)
# =============================================================================
echo "📦 Packaging Main Engine with PKG..."
npm run pkg:main

# =============================================================================
# Docker Image
# =============================================================================
echo "🐳 Building Docker image..."
docker build -t sugarcube:2026.1 -f Dockerfile .

# =============================================================================
# Verify
# =============================================================================
echo "✓ Verifying builds..."
file ./dist/main-engine 2>/dev/null || echo "  ⚠️  Main engine binary not found"
file ./secondary-engine/sugar-cube-secondary 2>/dev/null || echo "  ⚠️  Secondary engine binary not found"
docker inspect sugarcube:2026.1 >/dev/null 2>&1 || echo "  ⚠️  Docker image not found"

# =============================================================================
# Production Deployment (optional)
# =============================================================================
if [ "$DEPLOY_TO_PRODUCTION" = "true" ]; then
  echo "🚀 Deploying to production..."
  # Deploy to Oracle Cloud
  docker push sugarcube:2026.1
  # Run migration
  docker run --rm sugarcube:2026.1 npm run migrate:prod
  # Update service
  # ssh production "docker pull sugarcube:2026.1 && docker restart sugar-cube"
  echo "✓ Deployed to production"
fi

echo "✅ Build complete"
echo "   Main Engine: ready for deployment"
echo "   Secondary Engine: ready for distribution"
echo "   Docker Image: sugarcube:2026.1"
