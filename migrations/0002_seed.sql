INSERT INTO congregations (id, name, slug, is_primary, active)
VALUES ('00000000-0000-4000-8000-000000000001', 'IP Casa Caiada', 'ip-casa-caiada', 1, 1)
ON CONFLICT (slug) DO UPDATE SET
  name = excluded.name,
  is_primary = excluded.is_primary,
  active = 1,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
