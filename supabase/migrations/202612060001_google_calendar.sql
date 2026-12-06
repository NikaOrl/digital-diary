create table public.google_calendar_oauth (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  state_hash text unique not null,
  verifier text not null,
  expires_at timestamptz not null,
  claimed boolean not null default false
);

create table public.google_calendar_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_token text not null,
  calendar_ids text[],
  connection_id uuid not null default gen_random_uuid()
);

alter table public.google_calendar_oauth enable row level security;
alter table public.google_calendar_connections enable row level security;
revoke all on public.google_calendar_oauth, public.google_calendar_connections from public, anon, authenticated;
grant select, insert, update, delete on public.google_calendar_oauth, public.google_calendar_connections to service_role;

create function public.finish_google_calendar(p_owner uuid, p_state text, p_token text)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  delete from public.google_calendar_oauth
    where owner_id = p_owner and state_hash = p_state and claimed and expires_at > now();
  if not found then return false; end if;
  insert into public.google_calendar_connections (owner_id, encrypted_token)
    values (p_owner, p_token)
    on conflict (owner_id) do update set
      encrypted_token = excluded.encrypted_token, calendar_ids = null, connection_id = excluded.connection_id;
  return true;
end;
$$;

create function public.disconnect_google_calendar(p_owner uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare token text;
begin
  delete from public.google_calendar_oauth where owner_id = p_owner;
  delete from public.google_calendar_connections where owner_id = p_owner returning encrypted_token into token;
  return token;
end;
$$;

revoke all on function public.finish_google_calendar(uuid, text, text), public.disconnect_google_calendar(uuid) from public, anon, authenticated;
grant execute on function public.finish_google_calendar(uuid, text, text), public.disconnect_google_calendar(uuid) to service_role;
