create extension if not exists pgcrypto;

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null default 'Serviços',
  price numeric(8, 2) not null check (price >= 0),
  duration_minutes integer not null check (duration_minutes between 5 and 480),
  active boolean not null default true,
  sort_order integer not null default 0
);

create table if not exists public.business_hours (
  weekday smallint primary key check (weekday between 0 and 6),
  is_open boolean not null default false,
  opening_time time not null default '09:00',
  closing_time time not null default '18:00',
  slot_interval_minutes integer not null default 30 check (slot_interval_minutes between 5 and 240),
  check (closing_time > opening_time)
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (length(trim(customer_name)) between 2 and 80),
  phone text not null check (length(trim(phone)) between 8 and 24),
  service_id uuid not null references public.services(id),
  appointment_date date not null,
  starts_at time not null,
  duration_minutes integer not null check (duration_minutes between 5 and 480),
  notes text not null default '' check (length(notes) <= 400),
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists appointments_date_status_idx
  on public.appointments (appointment_date, status, starts_at);

create table if not exists public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  appointment_date date not null,
  starts_at time not null,
  ends_at time not null,
  reason text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (length(reason) <= 160)
);

create index if not exists blocked_slots_date_idx on public.blocked_slots (appointment_date, starts_at);

alter table public.services enable row level security;
alter table public.business_hours enable row level security;
alter table public.admin_users enable row level security;
alter table public.appointments enable row level security;
alter table public.blocked_slots enable row level security;

create or replace function public.prevent_blocked_slot_conflict()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.appointment_date::text));
  if exists (
    select 1 from public.appointments a
    where a.appointment_date = new.appointment_date
      and a.status in ('requested', 'confirmed')
      and (new.appointment_date + new.starts_at) < (new.appointment_date + a.starts_at + make_interval(mins => a.duration_minutes))
      and (new.appointment_date + new.ends_at) > (new.appointment_date + a.starts_at)
  ) then
    raise exception 'HORARIO_COM_AGENDAMENTO';
  end if;
  return new;
end;
$$;

create trigger blocked_slots_no_appointment_conflict
  before insert or update on public.blocked_slots
  for each row execute function public.prevent_blocked_slot_conflict();

create or replace function public.is_barber_admin()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

revoke all on function public.is_barber_admin() from public;
grant execute on function public.is_barber_admin() to authenticated;

create policy "Public can read active services"
  on public.services for select to anon, authenticated using (active or public.is_barber_admin());
create policy "Admins can manage services"
  on public.services for all to authenticated using (public.is_barber_admin()) with check (public.is_barber_admin());

create policy "Public can read business hours"
  on public.business_hours for select to anon, authenticated using (true);
create policy "Admins can manage business hours"
  on public.business_hours for all to authenticated using (public.is_barber_admin()) with check (public.is_barber_admin());

create policy "Admins can view own admin membership"
  on public.admin_users for select to authenticated using (user_id = auth.uid());

create policy "Admins can read appointments"
  on public.appointments for select to authenticated using (public.is_barber_admin());
create policy "Admins can update appointments"
  on public.appointments for update to authenticated using (public.is_barber_admin()) with check (public.is_barber_admin());
create policy "Admins can delete appointments"
  on public.appointments for delete to authenticated using (public.is_barber_admin());

create policy "Admins can manage blocked slots"
  on public.blocked_slots for all to authenticated using (public.is_barber_admin()) with check (public.is_barber_admin());

grant select on public.services, public.business_hours to anon, authenticated;
grant insert, update, delete on public.services, public.business_hours to authenticated;
grant select, update, delete on public.appointments to authenticated;
grant select, insert, delete on public.blocked_slots to authenticated;
grant select on public.admin_users to authenticated;

insert into public.services (name, category, price, duration_minutes, sort_order) values
  ('Corte', 'Serviços', 35.00, 30, 1),
  ('Corte com penteado', 'Serviços', 65.00, 60, 2),
  ('Corte + sobrancelha + bigode', 'Serviços', 45.00, 45, 3),
  ('Sobrancelha + bigode', 'Serviços', 10.00, 15, 4),
  ('Barba', 'Serviços', 25.00, 30, 5),
  ('Progressiva', 'Serviços', 75.00, 90, 6),
  ('Plano com 4 cortes', 'Planos mensais', 130.00, 30, 7),
  ('Plano com 4 cortes + 2 penteados', 'Planos mensais', 165.00, 45, 8)
on conflict (name) do update set
  category = excluded.category,
  price = excluded.price,
  duration_minutes = excluded.duration_minutes,
  active = true,
  sort_order = excluded.sort_order;

insert into public.business_hours (weekday, is_open, opening_time, closing_time, slot_interval_minutes) values
  (0, false, '09:00', '18:00', 30),
  (1, true, '09:00', '19:00', 30),
  (2, true, '09:00', '19:00', 30),
  (3, true, '09:00', '19:00', 30),
  (4, true, '09:00', '19:00', 30),
  (5, true, '09:00', '19:00', 30),
  (6, true, '09:00', '17:00', 30)
on conflict (weekday) do nothing;

create or replace function public.get_available_slots(p_date date, p_service_id uuid)
returns table (slot_time time)
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
declare
  v_hours public.business_hours%rowtype;
  v_duration integer;
begin
  if p_date is null or p_date < (now() at time zone 'America/Sao_Paulo')::date then
    return;
  end if;

  select * into v_hours from public.business_hours
  where weekday = extract(dow from p_date)::smallint and is_open;
  if not found then return; end if;

  select duration_minutes into v_duration from public.services
  where id = p_service_id and active;
  if not found then return; end if;

  return query
  select candidate::time
  from generate_series(
    p_date + v_hours.opening_time,
    p_date + v_hours.closing_time - make_interval(mins => v_duration),
    make_interval(mins => v_hours.slot_interval_minutes)
  ) as candidate
  where (p_date + candidate::time) > (now() at time zone 'America/Sao_Paulo')
    and not exists (
      select 1 from public.appointments a
      where a.appointment_date = p_date
        and a.status in ('requested', 'confirmed')
        and (p_date + candidate::time) < (p_date + a.starts_at + make_interval(mins => a.duration_minutes))
        and (p_date + candidate::time + make_interval(mins => v_duration)) > (p_date + a.starts_at)
    )
    and not exists (
      select 1 from public.blocked_slots b
      where b.appointment_date = p_date
        and (p_date + candidate::time) < (p_date + b.ends_at)
        and (p_date + candidate::time + make_interval(mins => v_duration)) > (p_date + b.starts_at)
    )
  order by candidate;
end;
$$;

create or replace function public.create_booking(
  p_customer_name text,
  p_phone text,
  p_service_id uuid,
  p_appointment_date date,
  p_starts_at time,
  p_notes text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_duration integer;
  v_hours public.business_hours%rowtype;
  v_appointment_id uuid;
begin
  if p_customer_name is null or length(trim(p_customer_name)) not between 2 and 80
     or p_phone is null or length(trim(p_phone)) not between 8 and 24
     or length(coalesce(p_notes, '')) > 400
     or p_appointment_date is null or p_starts_at is null then
    raise exception 'DADOS_INVALIDOS';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_appointment_date::text));

  if (p_appointment_date + p_starts_at) <= (now() at time zone 'America/Sao_Paulo')
     or p_appointment_date < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'HORARIO_PASSADO';
  end if;

  select duration_minutes into v_duration from public.services
  where id = p_service_id and active;
  if not found then raise exception 'SERVICO_INDISPONIVEL'; end if;

  select * into v_hours from public.business_hours
  where weekday = extract(dow from p_appointment_date)::smallint and is_open;
  if not found
     or p_starts_at < v_hours.opening_time
     or p_starts_at + make_interval(mins => v_duration) > v_hours.closing_time
     or mod(extract(epoch from (p_starts_at - v_hours.opening_time))::integer / 60, v_hours.slot_interval_minutes) <> 0 then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  if exists (
    select 1 from public.appointments a
    where a.appointment_date = p_appointment_date
      and a.status in ('requested', 'confirmed')
      and (p_appointment_date + p_starts_at) < (p_appointment_date + a.starts_at + make_interval(mins => a.duration_minutes))
      and (p_appointment_date + p_starts_at + make_interval(mins => v_duration)) > (p_appointment_date + a.starts_at)
  ) or exists (
    select 1 from public.blocked_slots b
    where b.appointment_date = p_appointment_date
      and (p_appointment_date + p_starts_at) < (p_appointment_date + b.ends_at)
      and (p_appointment_date + p_starts_at + make_interval(mins => v_duration)) > (p_appointment_date + b.starts_at)
  ) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  insert into public.appointments (
    customer_name, phone, service_id, appointment_date, starts_at, duration_minutes, notes
  ) values (
    trim(p_customer_name), trim(p_phone), p_service_id, p_appointment_date, p_starts_at, v_duration, coalesce(trim(p_notes), '')
  ) returning id into v_appointment_id;

  return v_appointment_id;
end;
$$;

revoke all on function public.get_available_slots(date, uuid) from public;
revoke all on function public.create_booking(text, text, uuid, date, time, text) from public;
grant execute on function public.get_available_slots(date, uuid) to anon, authenticated;
grant execute on function public.create_booking(text, text, uuid, date, time, text) to anon, authenticated;
