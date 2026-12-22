FROM node:22-alpine AS pdf-reader
WORKDIR /build
COPY scripts/pdf-reader.sh scripts/
RUN sh scripts/pdf-reader.sh

FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
COPY --from=pdf-reader /build/static/pdfjs/ static/pdfjs/
ENV ENV=production SCF_DB=/srv/data/scf.db
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"${PORT:-8000}\""]
