-- Least-privilege PostgreSQL role separation (run by DBA/migrator, never as app runtime superuser).
-- Replace passwords via secret manager before staging/production use.

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fightfor_app') THEN
        CREATE ROLE fightfor_app LOGIN PASSWORD 'localdev_app_change_me' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fightfor_readonly') THEN
        CREATE ROLE fightfor_readonly LOGIN PASSWORD 'localdev_ro_change_me' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;
END
$$;

GRANT CONNECT ON DATABASE fightfor TO fightfor_app, fightfor_readonly;
GRANT USAGE ON SCHEMA public TO fightfor_app, fightfor_readonly;

-- App runtime: CRUD on operational tables; append-only on ledger/audit (reinforced by DB triggers).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fightfor_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO fightfor_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO fightfor_readonly;
