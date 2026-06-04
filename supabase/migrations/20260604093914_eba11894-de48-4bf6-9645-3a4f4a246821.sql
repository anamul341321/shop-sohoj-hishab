CREATE POLICY "customer-files own read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'customer-files' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "customer-files own insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'customer-files' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "customer-files own update" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'customer-files' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "customer-files own delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'customer-files' AND (storage.foldername(name))[1] = auth.uid()::text);