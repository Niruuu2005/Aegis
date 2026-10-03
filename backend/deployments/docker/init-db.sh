#!/bin/bash
set -e

# Initializes independent service databases in PostgreSQL
# Enforces Rule 2: Database-per-Service Isolation
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE DATABASE asset_db;
    CREATE DATABASE policy_db;
    CREATE DATABASE assessment_db;
    CREATE DATABASE finding_db;
    CREATE DATABASE audit_db;
    CREATE DATABASE remediation_db;
    GRANT ALL PRIVILEGES ON DATABASE asset_db TO scm;
    GRANT ALL PRIVILEGES ON DATABASE policy_db TO scm;
    GRANT ALL PRIVILEGES ON DATABASE assessment_db TO scm;
    GRANT ALL PRIVILEGES ON DATABASE finding_db TO scm;
    GRANT ALL PRIVILEGES ON DATABASE audit_db TO scm;
    GRANT ALL PRIVILEGES ON DATABASE remediation_db TO scm;
EOSQL
