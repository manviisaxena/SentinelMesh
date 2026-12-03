#!/bin/bash
# simulate_credentials.sh — Credential stuffing attack simulation
#
# Attackers POST valid-looking login payloads to the API with wrong key,
# cycling through common username/password combos.
# NGINX → 401 → log-watcher → ingestion (access_denied) → detection → incident
# Different from bruteforce: realistic usernames show up in threat details.
#
# Usage: ./simulate_credentials.sh [gateway_url]

GATEWAY="${1:-http://localhost:8080}"
API_KEY="sentinel-demo-key-2026"

ATTACKER_IPS=(
  "91.108.56.130"    # Telegram-related scanner
  "162.247.74.201"   # Tor exit node
  "198.98.56.149"    # Tor exit node
  "199.195.250.77"   # Known credential stuffer
  "104.244.76.13"    # Tor exit node
)

USERNAMES=(
  "admin" "root" "administrator" "user" "test"
  "guest" "support" "info" "webmaster" "deploy"
)

echo "=== ATTACK 3: Credential Stuffing ==="
echo "Method  : Cycling known usernames with wrong API key"
echo "Detected: NGINX 401 → log-watcher → access_denied events"
echo "Gateway : $GATEWAY"
echo ""

for IP in "${ATTACKER_IPS[@]}"; do
  echo "--- Credential stuffer $IP trying ${#USERNAMES[@]} usernames ---"
  for USERNAME in "${USERNAMES[@]}"; do
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
      -X POST "$GATEWAY/api/logs" \
      -H "X-Forwarded-For: $IP" \
      -H "Content-Type: application/json" \
      -d "{\"username\":\"$USERNAME\",\"password\":\"password123\",\"action\":\"login\"}")
    printf "  %-15s → HTTP %s\n" "$USERNAME" "$STATUS"
    sleep 0.15
  done
  echo ""
done

echo "Waiting 5s for pipeline..."
sleep 5

echo ""
echo "=== Results ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/incidents" | python3 -c "
import json, sys
incs = json.load(sys.stdin)
attackers = set(['91.108.56.130','162.247.74.201','198.98.56.149','199.195.250.77','104.244.76.13'])
hits = [i for i in incs if i.get('source_ip') in attackers]
print(f'Incidents raised: {len(hits)}')
for i in hits[-5:]:
    print(f\"  INC-{str(i['id']).zfill(4)}  {i['source_ip']:20s}  score={i['risk_score']}  {i['severity']}\")
"
echo "Open $GATEWAY to see full details."
