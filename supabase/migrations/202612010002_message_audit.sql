CREATE TABLE IF NOT EXISTS public.messages (
  id text PRIMARY KEY,
  conversation_id text NOT NULL,
  sender_id text REFERENCES public.users(id) ON DELETE SET NULL,
  recipient_id text REFERENCES public.users(id) ON DELETE SET NULL,
  text text NOT NULL,
  created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_conversation_created
  ON public.messages(conversation_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS messages_created
  ON public.messages(created_at DESC, id DESC);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.messages FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.messages FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT ALL ON public.messages TO service_role';
  END IF;
END
$$;
