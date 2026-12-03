DO $$
DECLARE
  status_constraint text;
BEGIN
  SELECT con.conname INTO status_constraint
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE rel.relname = 'contact_invitations'
    AND nsp.nspname = 'public'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%pending%';

  IF status_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.contact_invitations DROP CONSTRAINT %I', status_constraint);
  END IF;
END
$$;

ALTER TABLE public.contact_invitations
  ADD CONSTRAINT contact_invitations_status_check
  CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired'));
