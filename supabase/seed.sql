insert into public.congregations (name, slug, is_primary)
values ('IP Casa Caiada', 'ip-casa-caiada', true)
on conflict (slug) do update set
  name = excluded.name,
  is_primary = excluded.is_primary,
  active = true,
  updated_at = now();
