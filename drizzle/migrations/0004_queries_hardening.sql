begin;

-- -----------------------------------------------------------------------------
-- Phase 1 — Containment: administrative RPCs, RLS helpers, and trigger
-- functions can no longer be executed by PUBLIC/anon. authenticated retains
-- EXECUTE on RPCs/helpers (RLS policies call helpers as the caller);
-- triggers fire independently of EXECUTE.
-- -----------------------------------------------------------------------------
revoke execute on function public.update_athlete_rating(uuid, numeric) from public, anon;
revoke execute on function public.update_group_monthly_fee(uuid, numeric) from public, anon;
revoke execute on function public.update_group_pix(uuid, text) from public, anon;
revoke execute on function public.get_user_group() from public, anon;
revoke execute on function public.is_group_admin(uuid, uuid) from public, anon;
revoke execute on function public.is_group_member(uuid, uuid) from public, anon;
revoke execute on function public.shares_group(uuid, uuid) from public, anon;
grant execute on function public.update_athlete_rating(uuid, numeric) to authenticated;
grant execute on function public.update_group_monthly_fee(uuid, numeric) to authenticated;
grant execute on function public.update_group_pix(uuid, text) to authenticated;
grant execute on function public.get_user_group() to authenticated;
grant execute on function public.is_group_admin(uuid, uuid) to authenticated;
grant execute on function public.is_group_member(uuid, uuid) to authenticated;
grant execute on function public.shares_group(uuid, uuid) to authenticated;

-- Trigger functions: nobody can execute them through the API.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as assinatura
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'enforce_capacity_on_match_guests',
        'enforce_capacity_on_match_presences',
        'handle_new_user',
        'validate_match_total_capacity'
      )
  loop
    execute format('revoke execute on function %s from public, anon', r.assinatura);
    if r.assinatura::text not like 'validate_match_total_capacity%' then
      execute format('revoke execute on function %s from authenticated', r.assinatura);
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Phase 2 — Rating: approved admin, range 0–10, no direct shortcut
-- -----------------------------------------------------------------------------
-- 1) RPC with an approved admin, an approved athlete, and range 0–10.
create or replace function public.update_athlete_rating(
  _target_user_id uuid,
  _new_rating numeric
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Acesso negado: autenticação necessária.';
  end if;

  if _new_rating is null or _new_rating < 0 or _new_rating > 10 then
    raise exception 'Nota inválida: deve estar entre 0 e 10.';
  end if;

  -- APPROVED admin in a group where the athlete is also an APPROVED member.
  select gm_admin.group_id into v_group_id
  from group_members gm_admin
  join group_members gm_target
    on gm_admin.group_id = gm_target.group_id
  where gm_admin.user_id = auth.uid()
    and gm_admin.role = 'admin'
    and gm_admin.status = 'approved'
    and gm_target.user_id = _target_user_id
    and gm_target.status = 'approved'
  limit 1;

  if v_group_id is null then
    raise exception 'Acesso negado: você não é administrador aprovado do grupo deste atleta.';
  end if;

  update profiles
  set rating = _new_rating
  where id = _target_user_id;

  if not found then
    raise exception 'Atleta não encontrado.';
  end if;
end;
$function$;

-- Reassert Phase 1 containment (CREATE OR REPLACE preserves the ACL,
-- but making this explicit protects against future function recreation).
revoke execute on function public.update_athlete_rating(uuid, numeric)
  from public, anon;
grant execute on function public.update_athlete_rating(uuid, numeric)
  to authenticated;

-- 2) Range CHECK on both tables that have a rating.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_rating_range_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_rating_range_check
      check (rating >= 0 and rating <= 10);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'match_guests_rating_range_check'
      and conrelid = 'public.match_guests'::regclass
  ) then
    alter table public.match_guests
      add constraint match_guests_rating_range_check
      check (rating >= 0 and rating <= 10);
  end if;
end $$;

-- 3) Close the direct shortcut on the profiles table.
-- The SECURITY INVOKER trigger is intentional: when the writer is the
-- API as 'authenticated', the rating does not change; when the writer is
-- the SECURITY DEFINER RPC (the function owner) or the SQL Editor, it passes.
-- On API INSERT, the rating is forced to the default value of 5.
create or replace function public.protect_profile_rating()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.rating := 5;
    elsif new.rating is distinct from old.rating then
      raise exception 'A nota só pode ser alterada por um administrador do grupo.';
    end if;
  end if;
  return new;
end;
$function$;

revoke execute on function public.protect_profile_rating()
  from public, anon, authenticated;

drop trigger if exists protect_profile_rating on public.profiles;
create trigger protect_profile_rating
  before insert or update on public.profiles
  for each row
  execute function public.protect_profile_rating();

-- -----------------------------------------------------------------------------
-- Phase 3 — Guests: end of public policies
-- -----------------------------------------------------------------------------
-- 1) Remove the permissive public policies.
drop policy if exists "Permitir leitura pública de guest_invites"
  on public.guest_invites;
drop policy if exists "Permitir inserção pública em match_guests"
  on public.match_guests;
drop policy if exists "Permitir atualização em match_guests para autenticados"
  on public.match_guests;
drop policy if exists "Permitir exclusão em match_guests para autenticados"
  on public.match_guests;

-- 2) UPDATE of a guest is only allowed for an approved group admin
--    (approval flow in Admin). The host does NOT approve their own
--    guest; they can already remove them through the existing policy.
drop policy if exists "admins update guests" on public.match_guests;
create policy "admins update guests"
  on public.match_guests
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.matches m
      where m.id = match_guests.match_id
        and public.is_group_admin(m.group_id, auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.matches m
      where m.id = match_guests.match_id
        and public.is_group_admin(m.group_id, auth.uid())
    )
  );

-- 3) anon loses all direct access to both tables.
--    The only public path is now the token-based RPCs.
revoke all on table public.guest_invites from anon;
revoke all on table public.match_guests from anon;

-- 4) authenticated retains only what the app uses:
--    guest_invites: SELECT/INSERT/DELETE (create, read, and delete an invite)
--    match_guests:  SELECT/UPDATE/DELETE (read, approve, and remove a guest)
--    Direct INSERT into match_guests is removed: guests join through an RPC.
revoke update, truncate, trigger, references
  on table public.guest_invites from authenticated;
revoke insert, truncate, trigger, references
  on table public.match_guests from authenticated;

-- -----------------------------------------------------------------------------
-- Phase 4 — Least privilege and remaining validations
-- -----------------------------------------------------------------------------
-- 1) anon has no direct access to any app table.
revoke all on table
  public.group_members,
  public.groups,
  public.match_presences,
  public.matches,
  public.monthly_payments,
  public.profiles
from anon;

-- 2) authenticated has only the access used by the interface.
-- profiles: read, create their own, and edit their own (no delete).
revoke delete, truncate, trigger, references
  on table public.profiles from authenticated;
-- group_members: read, approve/edit, and remove (insert is through
-- complete_onboarding, SECURITY DEFINER).
revoke insert, truncate, trigger, references
  on table public.group_members from authenticated;
-- groups: no direct access; RPC only.
revoke all on table public.groups from authenticated;
-- match_presences: read, confirm, and remove their own attendance.
revoke update, truncate, trigger, references
  on table public.match_presences from authenticated;
-- matches: read, create, and close/edit (admin). No delete.
revoke delete, truncate, trigger, references
  on table public.matches from authenticated;
-- monthly_payments: read, submit, and review (admin). No delete.
revoke delete, truncate, trigger, references
  on table public.monthly_payments from authenticated;

-- 3) End unrestricted INSERT on groups.
drop policy if exists "Enable insert for authenticated users"
  on public.groups;

-- 4) One payment per group/user/month (a rejected payment does not block resubmission).
create unique index if not exists monthly_payments_one_per_month
  on public.monthly_payments (
    group_id,
    user_id,
    (date_trunc('month', reference_month::timestamp))
  )
  where status <> 'rejected';

-- 5) get_user_group with invite_code/pix_key masked by role/status.
create or replace function public.get_user_group()
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_group json;
begin
  select jsonb_build_object(
    'id', g.id,
    'name', g.name,
    'slug', g.slug,
    'invite_code',
      case
        when gm.role = 'admin' and gm.status = 'approved'
        then g.invite_code
      end,
    'pix_key',
      case
        when gm.status = 'approved'
        then g.pix_key
      end,
    'created_at', g.created_at,
    'max_confirmed', g.max_confirmed,
    'monthly_fee', g.monthly_fee
  )::json
  into v_group
  from groups g
  join group_members gm on gm.group_id = g.id
  where gm.user_id = auth.uid()
  order by (gm.status = 'approved') desc
  limit 1;

  return v_group;
end;
$function$;

revoke execute on function public.get_user_group() from public, anon;
grant execute on function public.get_user_group() to authenticated;

-- 6a) Monthly fee: approved admin and valid amount.
create or replace function public.update_group_monthly_fee(
  _group_id uuid,
  _monthly_fee numeric
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_group_admin(_group_id, auth.uid()) then
    raise exception 'Acesso negado: você não é administrador aprovado deste grupo.';
  end if;

  if _monthly_fee is null or _monthly_fee < 0 then
    raise exception 'Valor inválido: a mensalidade não pode ser negativa.';
  end if;

  update groups
  set monthly_fee = _monthly_fee
  where id = _group_id;

  if not found then
    raise exception 'Grupo não encontrado.';
  end if;
end;
$function$;

revoke execute on function public.update_group_monthly_fee(uuid, numeric)
  from public, anon;
grant execute on function public.update_group_monthly_fee(uuid, numeric)
  to authenticated;

-- 6b) Pix: approved admin (already required) + valid key, saved without spaces.
create or replace function public.update_group_pix(
  _group_id uuid,
  _pix_key text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_group_admin(_group_id, auth.uid()) then
    raise exception 'Acesso negado: apenas administradores aprovados podem alterar a chave PIX.';
  end if;

  if _pix_key is null
     or char_length(trim(_pix_key)) = 0
     or char_length(trim(_pix_key)) > 200 then
    raise exception 'Chave PIX inválida.';
  end if;

  update groups
  set pix_key = trim(_pix_key)
  where id = _group_id;

  if not found then
    raise exception 'Grupo não encontrado.';
  end if;
end;
$function$;

revoke execute on function public.update_group_pix(uuid, text)
  from public, anon;
grant execute on function public.update_group_pix(uuid, text)
  to authenticated;

-- 7) End the public invite-code oracle.
revoke execute on function public.invite_code_exists(text)
  from public, anon, authenticated;

commit;