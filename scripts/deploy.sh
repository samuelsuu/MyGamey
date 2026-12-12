#!/usr/bin/env bash
# Deploys to Vercel production. harvestlc.vercel.app is the project's domain, so it follows automatically.
set -euo pipefail
npx --yes vercel@69.1.0 deploy --prod --yes
echo "Live at: https://harvestlc.vercel.app"
