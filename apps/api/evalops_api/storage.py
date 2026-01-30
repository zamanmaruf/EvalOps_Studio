import io
import json
import os
from datetime import datetime
from typing import Any, Dict

from minio import Minio


MINIO_ENDPOINT = os.getenv("MINIO_ENDPOINT", "http://minio:9000")
MINIO_ROOT_USER = os.getenv("MINIO_ROOT_USER", "evalops_minio")
MINIO_ROOT_PASSWORD = os.getenv("MINIO_ROOT_PASSWORD", "evalops_minio_password")
TRACES_BUCKET = os.getenv("MINIO_BUCKET_TRACES", "evalops-traces")


def _client() -> Minio:
    secure = MINIO_ENDPOINT.startswith("https://")
    endpoint = MINIO_ENDPOINT.replace("http://", "").replace("https://", "")
    return Minio(endpoint, access_key=MINIO_ROOT_USER, secret_key=MINIO_ROOT_PASSWORD, secure=secure)


def ensure_buckets() -> None:
    client = _client()
    if not client.bucket_exists(TRACES_BUCKET):
        client.make_bucket(TRACES_BUCKET)


def store_trace_payload(project_id: int, trace_id: str, payload: Dict[str, Any]) -> str:
    """Store a full trace payload JSON blob in MinIO and return its object key."""
    client = _client()
    ensure_buckets()
    ts = datetime.utcnow().strftime("%Y%m%dT%H%M%S%f")
    object_key = f"projects/{project_id}/traces/{ts}_{trace_id}.json"
    data = json.dumps(payload).encode("utf-8")
    client.put_object(
        TRACES_BUCKET,
        object_key,
        length=len(data),
        data=io.BytesIO(data),
        content_type="application/json",
    )
    return object_key


def fetch_trace_payload(object_key: str) -> Dict[str, Any]:
    client = _client()
    response = client.get_object(TRACES_BUCKET, object_key)
    try:
        raw = response.read()
    finally:
        response.close()
        response.release_conn()
    return json.loads(raw.decode("utf-8"))


def delete_trace_blob(object_key: str) -> None:
    """Remove a trace payload blob from MinIO. Idempotent if object is missing."""
    client = _client()
    try:
        client.remove_object(TRACES_BUCKET, object_key)
    except Exception:
        pass

