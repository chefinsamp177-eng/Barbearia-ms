begin;

insert into public.business_hours (
  weekday,
  is_open,
  opening_time,
  closing_time,
  slot_interval_minutes
) values
  (0, true, '13:30', '23:30', 60),
  (1, true, '13:30', '23:30', 60),
  (2, true, '13:30', '23:30', 60),
  (3, true, '13:30', '23:30', 60),
  (4, true, '13:30', '23:30', 60),
  (5, true, '13:30', '23:30', 60),
  (6, true, '13:30', '23:30', 60)
on conflict (weekday) do update set
  is_open = excluded.is_open,
  opening_time = excluded.opening_time,
  closing_time = excluded.closing_time,
  slot_interval_minutes = excluded.slot_interval_minutes;

commit;
