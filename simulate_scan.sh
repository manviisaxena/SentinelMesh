#!/bin/bash
# simulate_scan.sh — Recon / path-scanning attack simulation
#
# Attackers probe hidden endpoints like /admin, /.env, /config.
# NGINX returns 404 → log-watcher → ingestion (other/recon) → detection → incident
#
# Usage: ./simulate_scan.sh [gateway_url]

GATEWAY="${1:-http://localhost:8080}"
API_KEY="sentinel-demo-key-2026"

ATTACKER_IPS=(
  "45.33.32.156"     # Linode scanner (Shodan host)
  "80.82.77.33"      # Shodan scanner
  "71.6.167.142"     # Shodan scanner
  "66.240.192.138"   # Shodan scanner
  "5.2.69.50"        # Known scanner
)

# Common paths attackers probe looking for exposed configs/admin panels
SCAN_PATHS=(
  "/.env"
  "/admin"
  "/config"
  "/.git/config"
  "/wp-admin"
  "/phpmyadmin"
  "/api/v1/admin"
  "/actuator/env"
  "/console"
  "/.aws/credentials"
)

echo "=== ATTACK 2: Recon / Path Scanning ==="
echo "Method  : Probing hidden/sensitive endpoints"
echo "Detected: NGINX 404 → log-watcher → recon_probe events"
echo "Gateway : $GATEWAY"
echo ""

for IP in "${ATTACKER_IPS[@]}"; do
  echo "--- Scanner $IP probing ${#SCAN_PATHS[@]} paths ---"
  for PROBE in "${SCAN_PATHS[@]}"; do
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
      -H "X-Forwarded-For: $IP" \
      "$GATEWAY$PROBE")
    printf "  %-30s → HTTP %s\n" "$PROBE" "$STATUS"
    sleep 0.15
  done
  echo ""
done

echo "Waiting 5s for pipeline..."
sleep 5

echo ""
echo "=== Results ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/threats" | python3 -c "
import json, sys
threats = json.load(sys.stdin)
attackers = set(['45.33.32.156','80.82.77.33','71.6.167.142','66.240.192.138','5.2.69.50'])
hits = [t for t in threats if t.get('source_ip') in attackers]
print(f'Threat signals: {len(hits)}')
for t in hits[-5:]:
    print(f\"  {t['source_ip']:20s}  score={t['risk_score']:3d}  {t['severity']:8s}  {t.get('reasons','')}\")
"
echo "Open $GATEWAY to see full details."
