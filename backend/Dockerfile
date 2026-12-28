FROM python:3.14-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home travel && mkdir /data && chown travel /data
COPY app app
USER travel
ENV DATABASE_URL=sqlite+aiosqlite:////data/vromon.db
CMD ["sh","-c","exec python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
