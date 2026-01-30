FROM python:3.11-slim

WORKDIR /repo

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY . /repo

WORKDIR /repo/apps/worker

RUN pip install --no-cache-dir -r requirements.txt

# Make API package importable
ENV PYTHONPATH="/repo/apps/api:/repo/packages/shared/python"

CMD ["celery", "-A", "evalops_worker.celery_app", "worker", "--loglevel=info"]

