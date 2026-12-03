import os, logging, httpx
from fastapi import FastAPI
from shared.db import init_db, execute, fetch_one
logging.basicConfig(level=os.getenv("LOG_LEVEL","INFO"))
app=FastAPI(title="SentinelMesh Threat Intelligence",version="1.0.0")

VT_KEY=os.getenv("VIRUSTOTAL_API_KEY","")
VT_URL="https://www.virustotal.com/api/v3/ip_addresses/{}"

PRIVATE_PREFIXES=("10.","172.16.","172.17.","172.18.","172.19.","172.20.",
    "172.21.","172.22.","172.23.","172.24.","172.25.","172.26.","172.27.",
    "172.28.","172.29.","172.30.","172.31.","192.168.","127.","0.","::1","fc","fd")

def is_private(ip:str)->bool:
    return any(ip.startswith(p) for p in PRIVATE_PREFIXES)

def vt_lookup(ip:str)->dict|None:
    if not VT_KEY or is_private(ip):
        return None
    # check cache first
    cached=fetch_one("SELECT * FROM iocs WHERE ip=%s AND source='virustotal'",(ip,))
    if cached:
        logging.info(f"vt_cache_hit: {ip}")
        return dict(cached)
    try:
        r=httpx.get(VT_URL.format(ip),headers={"x-apikey":VT_KEY},timeout=5.0)
        if r.status_code==404:
            return None
        r.raise_for_status()
        data=r.json().get("data",{}).get("attributes",{})
        stats=data.get("last_analysis_stats",{})
        malicious=stats.get("malicious",0)
        suspicious=stats.get("suspicious",0)
        total=sum(stats.values()) or 1
        # score 0-100: weighted by malicious/suspicious vendor votes
        reputation=min(100,int((malicious*3+suspicious)*100//total))
        cats=data.get("tags",[]) or list((data.get("categories") or {}).values())
        category=cats[0] if cats else ("malicious" if malicious>0 else "clean")
        notes=f"VT: {malicious} malicious, {suspicious} suspicious out of {total} vendors"
        # cache it
        execute("INSERT INTO iocs(ip,reputation,category,notes,source) VALUES(%s,%s,%s,%s,'virustotal') ON CONFLICT(ip) DO UPDATE SET reputation=EXCLUDED.reputation,category=EXCLUDED.category,notes=EXCLUDED.notes,source='virustotal'",
            (ip,reputation,category,notes))
        logging.info(f"vt_lookup: {ip} reputation={reputation} category={category}")
        return {"ip":ip,"reputation":reputation,"category":category,"notes":notes,"source":"virustotal","found":True}
    except Exception:
        logging.exception(f"vt_lookup_failed: {ip}")
        return None

@app.on_event("startup")
def startup():
    init_db(["CREATE TABLE IF NOT EXISTS iocs (ip TEXT PRIMARY KEY, reputation INTEGER NOT NULL, category TEXT NOT NULL, notes TEXT NOT NULL)",
             "ALTER TABLE iocs ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'local'"])
    # seed local demo IOCs
    for row in [
        ("198.51.100.23",95,"malware","Seeded demo IOC — documentation IP","local"),
        ("203.0.113.77",75,"suspicious","Seeded demo IOC — documentation IP","local"),
        ("192.0.2.1",80,"scanner","Seeded demo IOC — documentation IP","local"),
    ]:
        execute("INSERT INTO iocs(ip,reputation,category,notes,source) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(ip) DO NOTHING",row)
    if VT_KEY:
        logging.info("VirusTotal API key detected — live enrichment enabled")
    else:
        logging.info("No VIRUSTOTAL_API_KEY — using local IOC database only")

@app.get("/health")
def health():
    return {"status":"ok","service":"intelligence","vt_configured":bool(VT_KEY),"circuit_breaker":"n/a"}

@app.get("/api/intelligence/ip/{ip}")
def lookup(ip:str):
    # 1. try VirusTotal (real or cached)
    vt=vt_lookup(ip)
    if vt:
        return {**vt,"found":True}
    # 2. fall back to local IOC DB
    row=fetch_one("SELECT * FROM iocs WHERE ip=%s",(ip,))
    if row:
        return {**dict(row),"found":True}
    return {"ip":ip,"reputation":0,"category":"not_listed","notes":"No IOC match","source":"none","found":False}
