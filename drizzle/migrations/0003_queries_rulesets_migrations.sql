-- =============================================================================
-- Supabase SQL Queries and Functions Log
-- Database structure, SQL functions (RPCs), and RLS policies for Bora pro Baba
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Table Schema & Alterations
-- -----------------------------------------------------------------------------

-- Stores athlete monthly fee records
CREATE TABLE IF NOT EXISTS public.monthly_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reference_month DATE NOT NULL,
    amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Add status column to match_guests if it does not exist yet
ALTER TABLE public.match_guests ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';

-- Optional: update legacy guests to 'approved' so they do not disappear from the current list
UPDATE public.match_guests SET status = 'approved' WHERE status IS NULL;


-- -----------------------------------------------------------------------------
-- 2. Remote Procedure Calls (RPCs)
-- -----------------------------------------------------------------------------

-- Fetches the active group associated with the currently authenticated user
CREATE OR REPLACE FUNCTION public.get_user_group()
RETURNS SETOF public.groups
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT g.*
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = auth.uid()
    AND gm.status = 'approved'
  LIMIT 1;
$$;

-- Updates the default monthly fee (monthly_fee) for a specific group (Admin only)
CREATE OR REPLACE FUNCTION public.update_group_monthly_fee(
  _group_id UUID,
  _monthly_fee NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Verify if caller is group admin
  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = _group_id
      AND user_id = auth.uid()
      AND role = 'admin'
  ) THEN
    UPDATE public.groups
    SET monthly_fee = _monthly_fee
    WHERE id = _group_id;
  ELSE
    RAISE EXCEPTION 'Unauthorized: User is not an admin of this group.';
  END IF;
END;
$$;

-- Updates the PIX key (pix_key) registered for the group (Admin only)
CREATE OR REPLACE FUNCTION public.update_group_pix(
  _group_id UUID,
  _pix_key TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = _group_id
      AND user_id = auth.uid()
      AND role = 'admin'
  ) THEN
    UPDATE public.groups
    SET pix_key = _pix_key
    WHERE id = _group_id;
  ELSE
    RAISE EXCEPTION 'Unauthorized: User is not an admin of this group.';
  END IF;
END;
$$;

-- Updates an athlete's rating score (0.0 to 10.0) used for team drawing algorithms
CREATE OR REPLACE FUNCTION public.update_athlete_rating(
  _target_user_id UUID,
  _new_rating NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.profiles
  SET rating = _new_rating
  WHERE id = _target_user_id;
END;
$$;


-- -----------------------------------------------------------------------------
-- 3. Row Level Security (RLS) Policies
-- -----------------------------------------------------------------------------

-- Enable RLS on monthly_payments
ALTER TABLE public.monthly_payments ENABLE ROW LEVEL SECURITY;

-- Allow users to read their own payments or admins to view all group payments
CREATE POLICY "Users can view own payments or group admins view all"
ON public.monthly_payments
FOR SELECT
USING (
  user_id = auth.uid() OR
  EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = monthly_payments.group_id
      AND gm.user_id = auth.uid()
      AND gm.role = 'admin'
  )
);

-- Allow users to submit their payment records
CREATE POLICY "Users can insert own monthly payments"
ON public.monthly_payments
FOR INSERT
WITH CHECK (
  user_id = auth.uid()
);

-- Allow admins to approve or reject payments
CREATE POLICY "Group admins can update payment status"
ON public.monthly_payments
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = monthly_payments.group_id
      AND gm.user_id = auth.uid()
      AND gm.role = 'admin'
  )
);

-- Allow visitors to access match invite tokens
CREATE POLICY "Permitir leitura pública de guest_invites"
ON public.guest_invites
FOR SELECT
USING (true);

-- Allow anyone to insert visitors on the match list
CREATE POLICY "Permitir inserção pública em match_guests"
ON public.match_guests
FOR INSERT
WITH CHECK (true);

-- Ensure UPDATE policies allow changing the guest status
CREATE POLICY "Permitir atualização em match_guests para autenticados"
ON public.match_guests
FOR UPDATE
USING (true)
WITH CHECK (true);

-- Ensure DELETE policies allow removing the guest if declined
CREATE POLICY "Permitir exclusão em match_guests para autenticados"
ON public.match_guests
FOR DELETE
USING (true);

-- Central function for validating outfield player capacity (outfield members + approved outfield guests)
CREATE OR REPLACE FUNCTION public.validate_match_total_capacity(
  p_match_id uuid,
  p_exclude_presence_id uuid DEFAULT NULL,
  p_exclude_guest_id uuid DEFAULT NULL,
  p_check_capacity boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_players integer;
  v_is_open boolean;
  v_presences_count integer;
  v_guests_count integer;
  v_total_count integer;
BEGIN
  SELECT max_players, is_open
    INTO v_max_players, v_is_open
    FROM public.matches
   WHERE id = p_match_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found.', p_match_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_is_open IS FALSE THEN
    RAISE EXCEPTION 'Registration for this match is closed.'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_check_capacity AND v_max_players IS NOT NULL THEN
    -- Count only outfield members (exclude goalkeepers)
    SELECT COUNT(*)
      INTO v_presences_count
      FROM public.match_presences mp
      LEFT JOIN public.profiles pr ON pr.id = mp.user_id
     WHERE mp.match_id = p_match_id
       AND COALESCE(pr.primary_position, 'midfielder') <> 'goalkeeper'
       AND (p_exclude_presence_id IS NULL OR mp.id <> p_exclude_presence_id);

    -- Count only approved outfield guests (exclude goalkeepers)
    SELECT COUNT(*)
      INTO v_guests_count
      FROM public.match_guests mg
     WHERE mg.match_id = p_match_id
       AND mg.status = 'approved'
       AND COALESCE(mg.position, 'midfielder') <> 'goalkeeper'
       AND (p_exclude_guest_id IS NULL OR mg.id <> p_exclude_guest_id);

    v_total_count := v_presences_count + v_guests_count;

    IF v_total_count >= v_max_players THEN
      RAISE EXCEPTION 'outfield_limit_reached: The total limit of % outfield participants has been reached for this match.', v_max_players
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
END;
$$;

-- Trigger function for match_presences
CREATE OR REPLACE FUNCTION public.enforce_capacity_on_match_presences()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_primary_position text;
  v_is_outfield boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.match_id = NEW.match_id THEN
    RETURN NEW;
  END IF;

  SELECT primary_position
    INTO v_primary_position
    FROM public.profiles
   WHERE id = NEW.user_id;

  v_is_outfield := (COALESCE(v_primary_position, 'midfielder') <> 'goalkeeper');

  PERFORM public.validate_match_total_capacity(
    p_match_id := NEW.match_id,
    p_exclude_presence_id := CASE WHEN TG_OP = 'UPDATE' THEN NEW.id ELSE NULL END,
    p_exclude_guest_id := NULL,
    p_check_capacity := v_is_outfield
  );

  RETURN NEW;
END;
$$;

-- Trigger function for match_guests
CREATE OR REPLACE FUNCTION public.enforce_capacity_on_match_guests()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_counts_as_active boolean;
  v_was_active boolean;
BEGIN
  IF NEW.status <> 'approved' THEN
    RETURN NEW;
  END IF;

  v_counts_as_active := (COALESCE(NEW.position, 'midfielder') <> 'goalkeeper');

  IF TG_OP = 'UPDATE' THEN
    v_was_active := (
      OLD.status = 'approved'
      AND COALESCE(OLD.position, 'midfielder') <> 'goalkeeper'
      AND OLD.match_id = NEW.match_id
    );
    IF v_was_active OR NOT v_counts_as_active THEN
      RETURN NEW;
    END IF;
  END IF;

  PERFORM public.validate_match_total_capacity(
    p_match_id := NEW.match_id,
    p_exclude_presence_id := NULL,
    p_exclude_guest_id := CASE WHEN TG_OP = 'UPDATE' THEN NEW.id ELSE NULL END,
    p_check_capacity := v_counts_as_active
  );

  RETURN NEW;
END;
$$;

-- Create the triggers on both tables
CREATE TRIGGER trg_enforce_capacity_match_presences
BEFORE INSERT OR UPDATE OF match_id
ON public.match_presences
FOR EACH ROW
EXECUTE FUNCTION public.enforce_capacity_on_match_presences();

CREATE TRIGGER trg_enforce_capacity_match_guests
BEFORE INSERT OR UPDATE OF match_id, status, position
ON public.match_guests
FOR EACH ROW
EXECUTE FUNCTION public.enforce_capacity_on_match_guests();