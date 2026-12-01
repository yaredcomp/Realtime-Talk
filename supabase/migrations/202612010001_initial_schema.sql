CREATE TABLE IF NOT EXISTS public.users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  username text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended'))
);

CREATE TABLE IF NOT EXISTS public.sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at bigint NOT NULL,
  created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON public.sessions(expires_at);

CREATE TABLE IF NOT EXISTS public.contact_invitations (
  id text PRIMARY KEY,
  inviter_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invitee_email text NOT NULL,
  invitee_id text REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  created_at bigint NOT NULL,
  expires_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS invitations_recipient
  ON public.contact_invitations(invitee_email, status, expires_at);
CREATE INDEX IF NOT EXISTS invitations_inviter
  ON public.contact_invitations(inviter_id, status, expires_at);

CREATE TABLE IF NOT EXISTS public.contacts (
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  contact_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at bigint NOT NULL,
  PRIMARY KEY (user_id, contact_id),
  CHECK (user_id <> contact_id)
);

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

CREATE TABLE IF NOT EXISTS public.audit_events (
  id text PRIMARY KEY,
  actor_id text REFERENCES public.users(id) ON DELETE SET NULL,
  target_id text REFERENCES public.users(id) ON DELETE SET NULL,
  event text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_events_created
  ON public.audit_events(created_at DESC);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.users, public.sessions, public.contact_invitations, public.contacts, public.messages, public.audit_events FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.users, public.sessions, public.contact_invitations, public.contacts, public.messages, public.audit_events FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT ALL ON public.users, public.sessions, public.contact_invitations, public.contacts, public.messages, public.audit_events TO service_role';
  END IF;
END
$$;
