#!/bin/bash
set -euo pipefail

PLANTEAPP_DIR="/var/www/planteapp"
DEPLOY_USER="${1:-}"

cd "$PLANTEAPP_DIR"

if [ ! -d "app_old" ]; then
  echo "Error: app_old does not exist — nothing to roll back to."
  exit 1
fi

echo "Rolling back..."

[ -d "app_bad" ] && rm -rf app_bad
mv app app_bad
mv app_old app

if [ -n "$DEPLOY_USER" ]; then
  sudo -u "$DEPLOY_USER" pm2 restart planteapp \
    || sudo -u "$DEPLOY_USER" pm2 start dist/server/index.js --name planteapp --cwd "$PLANTEAPP_DIR/app" --node-args="--env-file=.env"
else
  pm2 restart planteapp \
    || pm2 start dist/server/index.js --name planteapp --cwd "$PLANTEAPP_DIR/app" --node-args="--env-file=.env"
fi

echo "Rollback complete. Failed version saved as app_bad."
echo "Remove it when satisfied: rm -rf $PLANTEAPP_DIR/app_bad"
