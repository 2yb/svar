create table if not exists public.shared_password_login_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists shared_password_login_limits_updated_idx
  on public.shared_password_login_limits(updated_at);

alter table public.shared_password_login_limits enable row level security;
revoke all on public.shared_password_login_limits from public, anon, authenticated;
grant select, insert, update, delete
  on public.shared_password_login_limits to service_role;

create or replace function public.consume_shared_password_login_attempt(
  p_attempt_key text,
  p_password_matches boolean
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_attempt public.shared_password_login_limits%rowtype;
  v_attempts integer;
  v_window_started_at timestamptz;
  v_locked_until timestamptz;
begin
  if p_attempt_key is null
    or p_attempt_key !~ '^[0-9a-f]{64}$'
    or p_password_matches is null
  then
    raise exception 'invalid_login_attempt' using errcode = '22023';
  end if;

  delete from public.shared_password_login_limits
  where key_hash in (
    select key_hash
    from public.shared_password_login_limits
    where updated_at < v_now - interval '24 hours'
    order by updated_at
    limit 50
  );

  insert into public.shared_password_login_limits (key_hash)
  values (p_attempt_key)
  on conflict (key_hash) do nothing;

  select *
  into v_attempt
  from public.shared_password_login_limits
  where key_hash = p_attempt_key
  for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > v_now then
    return query
      select false,
        greatest(1, ceil(extract(epoch from (v_attempt.locked_until - v_now)))::integer);
    return;
  end if;

  if p_password_matches then
    delete from public.shared_password_login_limits
    where key_hash = p_attempt_key;
    return query select true, 0;
    return;
  end if;

  if v_attempt.window_started_at <= v_now - interval '15 minutes' then
    v_attempts := 1;
    v_window_started_at := v_now;
  else
    v_attempts := v_attempt.failed_attempts + 1;
    v_window_started_at := v_attempt.window_started_at;
  end if;

  if v_attempts >= 5 then
    v_locked_until := v_now + interval '15 minutes';
  else
    v_locked_until := null;
  end if;

  update public.shared_password_login_limits
  set failed_attempts = v_attempts,
      window_started_at = v_window_started_at,
      locked_until = v_locked_until,
      updated_at = v_now
  where key_hash = p_attempt_key;

  return query
    select false,
      case
        when v_locked_until is null then 0
        else greatest(1, ceil(extract(epoch from (v_locked_until - v_now)))::integer)
      end;
end;
$$;

revoke all on function public.consume_shared_password_login_attempt(text, boolean)
  from public, anon, authenticated;
grant execute on function public.consume_shared_password_login_attempt(text, boolean)
  to service_role;
