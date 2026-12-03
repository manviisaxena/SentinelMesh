import subprocess, os, logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(level="INFO")
app = FastAPI(title="SentinelMesh Demo Controller")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

NAMESPACE = os.getenv("NAMESPACE", "default")
ALLOWED = {"ingestion", "detection", "intelligence", "incident"}

def kubectl(*args):
    cmd = ["kubectl", "-n", NAMESPACE, *args]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
    if result.returncode != 0:
        raise HTTPException(500, result.stderr.strip())
    return result.stdout.strip()

@app.get("/health")
def health(): return {"status": "ok", "service": "demo-controller"}

@app.post("/demo/kill/{service}")
def kill(service: str):
    if service not in ALLOWED:
        raise HTTPException(400, f"Unknown service: {service}")
    kubectl("scale", "deployment", service, "--replicas=0")
    return {"action": "killed", "service": service}

@app.post("/demo/restore/{service}")
def restore(service: str):
    if service not in ALLOWED:
        raise HTTPException(400, f"Unknown service: {service}")
    kubectl("scale", "deployment", service, "--replicas=1")
    return {"action": "restored", "service": service}

@app.get("/demo/status")
def status():
    out = kubectl("get", "pods", "-l",
                  "app in (ingestion,detection,intelligence,incident)",
                  "-o", "custom-columns=NAME:.metadata.name,APP:.metadata.labels.app,READY:.status.containerStatuses[0].ready,STATUS:.status.phase")
    lines = out.strip().split("\n")[1:]  # skip header
    pods = {}
    for line in lines:
        parts = line.split()
        if len(parts) >= 4:
            app_name = parts[1]
            pods[app_name] = {"ready": parts[2] == "true", "phase": parts[3]}
    return pods
