# Troubleshooting Docker Compose Issues

## Containers Stuck in "Waiting" State

If `postgres` and `redis` containers are stuck waiting for healthchecks:

### 1. Check for Port Conflicts

Postgres uses port `5432` and Redis uses `6379`. Check if these are already in use:

```bash
# Check for port conflicts
lsof -i :5432  # Postgres
lsof -i :6379  # Redis

# If ports are in use, either:
# - Stop the conflicting service
# - Or change ports in docker-compose.yml
```

### 2. Check Container Logs

```bash
# Check why containers aren't starting
docker compose -f infra/docker-compose.yml logs postgres
docker compose -f infra/docker-compose.yml logs redis

# Check all logs
docker compose -f infra/docker-compose.yml logs
```

### 3. Stop and Clean Up

```bash
# Stop everything
docker compose -f infra/docker-compose.yml down

# Remove volumes if corrupted (WARNING: deletes data)
docker compose -f infra/docker-compose.yml down -v

# Rebuild and start fresh
docker compose -f infra/docker-compose.yml up --build
```

### 4. Check Docker Resources

Ensure Docker Desktop has enough resources allocated:
- Memory: At least 4GB recommended
- CPU: At least 2 cores
- Disk space: Sufficient free space

### 5. Alternative: Start Services Individually

If healthchecks are the issue, temporarily remove healthcheck dependencies:

```bash
# Edit docker-compose.yml temporarily to remove healthcheck conditions
# Then start services manually to see what's failing
```
