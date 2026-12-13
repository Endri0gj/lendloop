#!/bin/sh
# Imports the exported workflows into the running n8n container.
set -e
docker compose exec n8n n8n import:workflow --separate --input=/workflows
echo "Imported. Now create the two credentials and activate the workflows (see README)."
