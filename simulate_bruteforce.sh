#!/bin/bash
# simulate_bruteforce.sh — API brute-force attack simulation
#
# 8 known Tor exit nodes hammer the API with no key.
# NGINX → 401 → log-watcher → ingestion (access_denied) → detection → CRITICAL incident
#
# Usage: ./simulate_bruteforce.sh [gateway_url] [requests_per_ip]

GATEWAY="${1:-http://localhost:8080}"
REPS="${2:-8}"
API_KEY="sentinel-demo-key-2026"

ATTACKER_IPS=(
  "185.220.101.47"   # Tor exit node
  "185.220.101.34"   # Tor exit node
  "192.42.116.16"    # Tor exit node
  "23.129.64.131"    # Tor exit node
  "5.2.69.50"        # Shodan scanner
  "80.82.77.33"      # Shodan scanner
  "193.32.162.179"   # Brute-force source
  "185.100.87.202"   # Tor exit node
)

echo "=== ATTACK 1: API Brute-Force ==="
echo "Method  : Rapid requests with no X-Api-Key header"
echo "Detected: NGINX 401 → log-watcher → access_denied events"
echo "Gateway : $GATEWAY"
echo ""

for IP in "${ATTACKER_IPS[@]}"; do
  echo "--- $IP firing $REPS unauthorized requests ---"
  for i in $(seq 1 $REPS); do
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
      -H "X-Forwarded-For: $IP" \
      -H "Content-Type: application/json" \
      "$GATEWAY/api/logs")
    printf "  %d/%d → HTTP %s\n" "$i" "$REPS" "$STATUS"
    sleep 0.2
  done
done

echo ""
echo "Waiting 5s for pipeline..."
sleep 5

echo ""
echo "=== Results ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/incidents" | python3 -c "
import json, sys
incs = json.load(sys.stdin)
attackers = set(['185.220.101.47','185.220.101.34','192.42.116.16','23.129.64.131',
                 '5.2.69.50','80.82.77.33','193.32.162.179','185.100.87.202'])
hits = [i for i in incs if i.get('source_ip') in attackers]
print(f'Incidents raised: {len(hits)}')
for i in hits[-5:]:
    print(f\"  INC-{str(i['id']).zfill(4)}  {i['source_ip']:20s}  score={i['risk_score']}  {i['severity']}\")
"
echo "Open $GATEWAY to see full details."
