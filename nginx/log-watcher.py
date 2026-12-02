import re, time, json, urllib.request, urllib.error, os

LOG_PATH   = "/var/log/nginx/access.log"
INGEST_URL = "http://ingestion:8001/api/logs"
DEDUP_SECS = 0.5
POLL_SLEEP = 0.1

LINE_RE = re.compile(r'"[A-Z]+ (\S+) HTTP/[\d.]+" (\d{3}) .*xff="([^"]*)"')

STATUS_MAP = {
    "401": ("access_denied",  "Unauthorized API access attempt detected by NGINX log watcher"),
    "404": ("other",          "Recon/path-scan attempt — unknown endpoint probed"),
}

def wait_for_file(path):
    while not os.path.exists(path):
        print(f"[log-watcher] waiting for {path} ...", flush=True)
        time.sleep(1)

def post_event(ip, event_type, message):
    payload = json.dumps({
        "source_ip":  ip,
        "event_type": event_type,
        "username":   "unknown",
        "message":    message,
    }).encode()
    req = urllib.request.Request(
        INGEST_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3) as resp:
            print(f"[log-watcher] {event_type} from {ip} → ingestion HTTP {resp.status}", flush=True)
    except Exception as exc:
        print(f"[log-watcher] post failed for {ip}: {exc}", flush=True)

def main():
    wait_for_file(LOG_PATH)
    last_seen = {}
    with open(LOG_PATH) as fh:
        fh.seek(0, 2)
        print("[log-watcher] tailing", LOG_PATH, flush=True)
        while True:
            line = fh.readline()
            if not line:
                time.sleep(POLL_SLEEP)
                continue
            m = LINE_RE.search(line)
            if not m:
                continue
            path, status, xff = m.group(1), m.group(2), m.group(3).strip()
            if status not in STATUS_MAP or not xff or xff == "-":
                continue
            ip = xff.split(",")[0].strip()
            # skip internal health checks
            if path == "/health":
                continue
            now = time.monotonic()
            key = f"{ip}:{status}"
            if now - last_seen.get(key, 0) < DEDUP_SECS:
                continue
            last_seen[key] = now
            event_type, message = STATUS_MAP[status]
            post_event(ip, event_type, f"{message}: {path}")

if __name__ == "__main__":
    main()
