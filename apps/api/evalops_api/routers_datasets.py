from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .db import get_db
from .dependencies import get_current_org
from .models import Dataset, DatasetVersion, Org, Project
from .storage import ensure_buckets

# Import task for async processing.
try:
    from evalops_api.tasks import process_dataset_upload_task
except ImportError:
    from .tasks import process_dataset_upload_task

router = APIRouter(prefix="/v1", tags=["datasets"])


class DatasetResponse(BaseModel):
    id: int
    project_id: int
    name: str
    description: str | None
    tags: List[str] | None
    created_at: str

    class Config:
        from_attributes = True


class DatasetVersionResponse(BaseModel):
    id: int
    dataset_id: int
    version: int
    item_count: int
    created_at: str

    class Config:
        from_attributes = True


class DatasetCreateRequest(BaseModel):
    name: str
    project_id: int
    description: str | None = None
    tags: List[str] | None = None


@router.get("/datasets", response_model=List[DatasetResponse])
def list_datasets(
    project_id: int = Query(...),
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    datasets = db.query(Dataset).filter(Dataset.project_id == project.id).all()
    return [
        DatasetResponse(
            id=d.id,
            project_id=d.project_id,
            name=d.name,
            description=d.description,
            tags=d.tags,
            created_at=d.created_at.isoformat(),
        )
        for d in datasets
    ]


@router.post("/datasets", response_model=DatasetResponse, status_code=status.HTTP_201_CREATED)
def create_dataset(
    payload: DatasetCreateRequest,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    dataset = Dataset(
        project_id=project.id,
        name=payload.name,
        description=payload.description,
        tags=payload.tags,
    )
    db.add(dataset)
    db.commit()
    db.refresh(dataset)
    return DatasetResponse(
        id=dataset.id,
        project_id=dataset.project_id,
        name=dataset.name,
        description=dataset.description,
        tags=dataset.tags,
        created_at=dataset.created_at.isoformat(),
    )


@router.post("/datasets/{dataset_id}/versions", response_model=DatasetVersionResponse)
def upload_dataset_version(
    dataset_id: int,
    file: UploadFile,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    dataset = db.query(Dataset).join(Project).filter(Dataset.id == dataset_id, Project.org_id == org.id).first()
    if not dataset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    # Stream file to temp location for worker processing.
    ensure_buckets()
    import tempfile
    import uuid

    temp_path = f"/tmp/dataset-{uuid.uuid4()}-{file.filename}"
    with open(temp_path, "wb") as f:
        content = file.file.read()
        f.write(content)

    # Get next version number.
    latest = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.dataset_id == dataset.id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    next_version = (latest.version + 1) if latest else 1

    # Create version record (item_count will be updated by worker).
    version = DatasetVersion(
        dataset_id=dataset.id,
        version=next_version,
        blob_path=f"pending-{uuid.uuid4()}",  # Temporary, will be updated by worker
        item_count=0,
    )
    db.add(version)
    db.commit()
    db.refresh(version)

    # Enqueue worker job to process file.
    process_dataset_upload_task.delay(dataset_id, version.id, temp_path, file.filename or "unknown")

    return DatasetVersionResponse(
        id=version.id,
        dataset_id=version.dataset_id,
        version=version.version,
        item_count=version.item_count,
        created_at=version.created_at.isoformat(),
    )


@router.get("/datasets/{dataset_id}", response_model=DatasetResponse)
def get_dataset(
    dataset_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    dataset = db.query(Dataset).join(Project).filter(Dataset.id == dataset_id, Project.org_id == org.id).first()
    if not dataset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")
    return DatasetResponse(
        id=dataset.id,
        project_id=dataset.project_id,
        name=dataset.name,
        description=dataset.description,
        tags=dataset.tags,
        created_at=dataset.created_at.isoformat(),
    )


@router.get("/datasets/{dataset_id}/versions", response_model=List[DatasetVersionResponse])
def list_dataset_versions(
    dataset_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    dataset = db.query(Dataset).join(Project).filter(Dataset.id == dataset_id, Project.org_id == org.id).first()
    if not dataset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")
    versions = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.dataset_id == dataset.id)
        .order_by(DatasetVersion.version.desc())
        .all()
    )
    return [
        DatasetVersionResponse(
            id=v.id,
            dataset_id=v.dataset_id,
            version=v.version,
            item_count=v.item_count,
            created_at=v.created_at.isoformat(),
        )
        for v in versions
    ]
