ALTER POLICY "Public can view settings"
ON public.site_settings
TO anon, authenticated
USING (key = 'prices_updated_at');