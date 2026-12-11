ALTER TABLE public.credential_anchor_jobs
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE public.template_anchor_jobs
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz;

DROP INDEX IF EXISTS public.credential_anchor_jobs_one_active;
CREATE UNIQUE INDEX credential_anchor_jobs_one_active
  ON public.credential_anchor_jobs (credential_id, operation)
  WHERE status IN ('queued','running','submitted','failed');

DROP INDEX IF EXISTS public.template_anchor_jobs_one_active;
CREATE UNIQUE INDEX template_anchor_jobs_one_active
  ON public.template_anchor_jobs (template_id, template_version)
  WHERE status IN ('queued','running','submitted','failed');

CREATE TABLE public.chain_worker_lock (
  id integer PRIMARY KEY CHECK (id = 1),
  holder text,
  locked_until timestamptz
);
INSERT INTO public.chain_worker_lock (id) VALUES (1);
ALTER TABLE public.chain_worker_lock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chain_worker_lock FROM anon, authenticated;
GRANT ALL ON public.chain_worker_lock TO service_role;

CREATE OR REPLACE FUNCTION public.chain_worker_try_lock(_holder text, _ttl_seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.chain_worker_lock
     SET holder = _holder,
         locked_until = now() + make_interval(secs => GREATEST(_ttl_seconds, 30))
   WHERE id = 1 AND (locked_until IS NULL OR locked_until < now());
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.chain_worker_unlock(_holder text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.chain_worker_lock
     SET holder = NULL, locked_until = NULL
   WHERE id = 1 AND holder = _holder;
$$;

REVOKE ALL ON FUNCTION public.chain_worker_try_lock(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chain_worker_unlock(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chain_worker_try_lock(text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.chain_worker_unlock(text) TO service_role;