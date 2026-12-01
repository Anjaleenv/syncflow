-- Applied automatically by StorageService when DATABASE_URL is configured.
-- Run as the backend database owner (the Supabase postgres role).
CREATE TABLE IF NOT EXISTS public.syncflow_records (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);

-- Database access is handled by the NestJS backend with its privileged connection.
ALTER TABLE public.syncflow_records ENABLE ROW LEVEL SECURITY;
