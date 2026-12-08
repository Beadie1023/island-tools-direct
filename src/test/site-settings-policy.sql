-- Run against the live database after changing settings permissions.
SELECT
  (SELECT count(*) = 1 AND bool_and(
    polcmd = 'r'
    AND pg_get_expr(polqual, polrelid) = '(key = ''prices_updated_at''::text)'
    AND polroles::regrole[]::text = '{anon,authenticated}'
  ) FROM pg_policy WHERE polrelid = 'public.site_settings'::regclass)
    AS only_price_update_is_public,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.site_settings'::regclass)
    AS row_protection_enabled,
  has_table_privilege('service_role', 'public.site_settings', 'INSERT,UPDATE')
    AS owner_updates_preserved;