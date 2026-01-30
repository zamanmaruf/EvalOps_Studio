import os
import sys

from celery import Celery

# Import tasks from API package.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))
from evalops_api.tasks import celery_app  # noqa: E402

# Re-export for worker entrypoint.
__all__ = ["celery_app"]

if __name__ == "__main__":
    celery_app.worker_main()

