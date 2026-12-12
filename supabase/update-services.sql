begin;

-- Keep existing appointment references by renaming the original services in place.
update public.services old_service
set name = 'Corte'
where old_service.name = 'Corte masculino'
  and not exists (select 1 from public.services existing where existing.name = 'Corte');

update public.services old_service
set name = 'Corte com penteado'
where old_service.name = 'Corte + Penteado'
  and not exists (select 1 from public.services existing where existing.name = 'Corte com penteado');

update public.services old_service
set name = 'Plano com 4 cortes'
where old_service.name = 'Plano mensal · 4 cortes'
  and not exists (select 1 from public.services existing where existing.name = 'Plano com 4 cortes');

update public.services old_service
set name = 'Plano com 4 cortes + 2 penteados'
where old_service.name = 'Plano mensal · 4 cortes + 2 penteados'
  and not exists (select 1 from public.services existing where existing.name = 'Plano com 4 cortes + 2 penteados');

update public.services
set active = false
where name in ('Corte masculino', 'Penteado', 'Corte + Penteado', 'Bigode', 'Sobrancelha', 'Corte + Barba');

insert into public.services (name, category, price, duration_minutes, active, sort_order) values
  ('Corte', 'Serviços', 35.00, 30, true, 1),
  ('Corte com penteado', 'Serviços', 65.00, 60, true, 2),
  ('Corte + sobrancelha + bigode', 'Serviços', 45.00, 45, true, 3),
  ('Sobrancelha + bigode', 'Serviços', 10.00, 15, true, 4),
  ('Barba', 'Serviços', 25.00, 30, true, 5),
  ('Progressiva', 'Serviços', 75.00, 90, true, 6),
  ('Plano com 4 cortes', 'Planos mensais', 130.00, 30, true, 7),
  ('Plano com 4 cortes + 2 penteados', 'Planos mensais', 165.00, 45, true, 8)
on conflict (name) do update set
  category = excluded.category,
  price = excluded.price,
  duration_minutes = excluded.duration_minutes,
  active = true,
  sort_order = excluded.sort_order;

commit;
