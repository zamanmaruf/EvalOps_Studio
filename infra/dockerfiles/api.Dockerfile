FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY . /repo
WORKDIR /repo/apps/api

RUN pip install --no-cache-dir -r requirements.txt

# Make shared Python package (ingest schema) importable
ENV PYTHONPATH="/repo/packages/shared/python:/repo/apps/api"

EXPOSE 8000

# Note: Seed script will be run via docker-compose command override
CMD ["uvicorn", "evalops_api.main:app", "--host", "0.0.0.0", "--port", "8000"]

