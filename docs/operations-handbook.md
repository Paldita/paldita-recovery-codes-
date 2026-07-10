# Sugar Cube Operations Handbook

## Deployment
- Build and start the production stack with `docker compose -f docker-compose.prod.yml up -d --build`.
- Verify the runtime health endpoints at `/health/live`, `/health/ready`, and `/health/metrics` on port `9100`.

## Backup and Restore
- Back up PostgreSQL data via `docker compose -f docker-compose.prod.yml exec postgres pg_dump -U sugar sugarcube > backup.sql`.
- Restore with `psql -U sugar -d sugarcube < backup.sql`.

## Rollback
- Revert to the previous tagged image or compose stack and restart the services.

## Secret Rotation
- Rotate JWT/HMAC/Infisical credentials in the deployment environment and restart the runtime.

## Observability
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3001
- Loki: http://localhost:3100

## Release Workflow
- Tag a release and let GitLab CI publish the build artifacts and deployment jobs.
