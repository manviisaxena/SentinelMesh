#!/bin/bash
# simulate_attack.sh — SentinelMesh real attack simulator
#
# Fires HTTP requests WITHOUT an API key so NGINX returns 401.
# Spoofs source IPs via X-Forwarded-For from known Tor exit nodes / scanners.
# The log-watcher sidecar reads NGINX access.log, detects 401s, and ships
# events to ingestion — the system discovers the attack from real logs.
#
# Usage: ./simulate_attack.sh [gateway_url] [requests_per_ip]

GATEWAY="${1:-http://localhost:8080}"
REPS="${2:-8}"
API_KEY="sentinel-demo-key-2026"

ATTACKER_IPS=(
  "185.220.101.47"   # Tor exit node
  "185.220.101.34"   # Tor exit node
  "192.42.116.16"    # Tor exit node (xs4all)
  "23.129.64.131"    # Tor exit node
  "5.2.69.50"        # Shodan-flagged scanner
  "80.82.77.33"      # Shodan-flagged scanner
  "193.32.162.179"   # Known brute-force source
  "185.100.87.202"   # Tor exit node
)

echo "=== SentinelMesh Coordinated Attack Simulation ==="
echo "Gateway     : $GATEWAY"
echo "Attackers   : ${#ATTACKER_IPS[@]} IPs"
echo "Requests/IP : $REPS"
echo "Total events: $((${#ATTACKER_IPS[@]} * REPS))"
echo ""
echo "Each request has NO API key → NGINX logs 401 → log-watcher detects → pipeline fires"
echo ""

for IP in "${ATTACKER_IPS[@]}"; do
  echo "--- $IP firing $REPS unauthorized requests ---"
  for i in $(seq 1 $REPS); do
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
      -H "X-Forwarded-For: $IP" \
      -H "Content-Type: application/json" \
      "$GATEWAY/api/logs")
    printf "  request %d/%d → HTTP %s\n" "$i" "$REPS" "$STATUS"
    sleep 0.2
  done
  echo ""
done

echo "Waiting 5s for log-watcher → ingestion → detection pipeline..."
sleep 5

echo ""
echo "=== Threat signals ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/threats" | \
  python3 -c "
import json, sys
threats = json.load(sys.stdin)
attackers = {'185.220.101.47','185.220.101.34','192.42.116.16','23.129.64.131',
             '5.2.69.50','80.82.77.33','193.32.162.179','185.100.87.202'}
hits = [t for t in threats if t.get('source_ip') in attackers]
if not hits:
    print('  No threats yet — log-watcher may still be processing. Retry in a moment.')
else:
    for t in hits[-8:]:
        print(f\"  {t['source_ip']:20s}  score={t['risk_score']:3d}  {t['severity']:8s}  {t.get('reasons','')}\")
"

echo ""
echo "=== Incidents ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/incidents" | \
  python3 -c "
import json, sys
incs = json.load(sys.stdin)
attackers = {'185.220.101.47','185.220.101.34','192.42.116.16','23.129.64.131',
             '5.2.69.50','80.82.77.33','193.32.162.179','185.100.87.202'}
hits = [i for i in incs if i.get('source_ip') in attackers]
if not hits:
    print('  No incidents yet — score may be below threshold. Check threats above.')
else:
    for i in hits[-8:]:
        print(f\"  INC-{str(i['id']).zfill(4)}  {i.get('source_ip','?'):20s}  score={i['risk_score']}  {i['severity']:8s}  {i['status']}\")
"

echo ""
echo "Open $GATEWAY or https://crucial-sprig-valid.ngrok-free.dev to see results live."
