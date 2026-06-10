#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

DASHBOARD_URL="http://localhost:8080"

echo "Building and starting the sandbox (api, worker, db, rabbitmq, dashboard)..."
docker compose up -d --build

echo -n "Waiting for the dashboard to become healthy"
for _ in $(seq 1 60); do
  if curl -fsS "$DASHBOARD_URL/health" >/dev/null 2>&1; then
    echo
    echo "Dashboard ready at $DASHBOARD_URL"
    case "$(uname)" in
      Darwin) open "$DASHBOARD_URL" || true ;;
      Linux) xdg-open "$DASHBOARD_URL" >/dev/null 2>&1 || true ;;
    esac
    echo "Tail logs with: docker compose logs -f dashboard worker"
    exit 0
  fi
  echo -n "."
  sleep 2
done

echo
echo "Dashboard did not become healthy in time. Check logs:"
echo "  docker compose logs dashboard api worker"
exit 1
