#!/bin/bash
# SentinelMesh attack simulator — fires rapid brute-force events from a known bad IP
# Usage: ./simulate_attack.sh [IP] [count]

IP="${1:-185.220.101.47}"
COUNT="${2:-8}"
GATEWAY="http://localhost:8080"
API_KEY="sentinel-demo-key-2026"

echo "=== SentinelMesh Attack Simulator ==="
echo "Target IP : $IP"
echo "Events    : $COUNT rapid login failures"
echo "Gateway   : $GATEWAY"
echo ""

for i in $(seq 1 $COUNT); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$GATEWAY/api/logs" \
    -H "X-Api-Key: $API_KEY" \
    -H "Content-Type: application/json" \
    -d "{\"source_ip\":\"$IP\",\"username\":\"root\",\"event_type\":\"login_failed\",\"message\":\"SSH brute-force attempt $i\"}")
  echo "  Event $i/$COUNT → HTTP $STATUS"
  sleep 0.3
done

echo ""
echo "Waiting 3s for async detection pipeline..."
sleep 3

echo ""
echo "=== Threat signals for $IP ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/threats" | \
  python3 -c "
import json,sys
threats=json.load(sys.stdin)
hits=[t for t in threats if t.get('source_ip')=='$IP']
if not hits:
    print('  No threats yet — try refreshing in a moment.')
else:
    for t in hits[-3:]:
        print(f\"  ID={t['id']}  score={t['risk_score']}  severity={t['severity']}  reasons={t.get('reasons','')}\")
"

echo ""
echo "=== Incidents for $IP ==="
curl -s -H "X-Api-Key: $API_KEY" "$GATEWAY/api/incidents" | \
  python3 -c "
import json,sys
incs=json.load(sys.stdin)
hits=[i for i in incs if i.get('source_ip')=='$IP']
if not hits:
    print('  No incident yet — score may be below threshold (35). Check threats above.')
else:
    for i in hits[-2:]:
        print(f\"  INC-{str(i['id']).zfill(4)}  score={i['risk_score']}  severity={i['severity']}  status={i['status']}\")
"

echo ""
echo "Open http://localhost:8080 or https://crucial-sprig-valid.ngrok-free.dev to see results in dashboard."
