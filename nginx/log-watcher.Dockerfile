FROM python:3.12-slim
COPY log-watcher.py /app/log-watcher.py
CMD ["python", "-u", "/app/log-watcher.py"]
