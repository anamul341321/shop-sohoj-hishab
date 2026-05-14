
ALTER TABLE public.account_balances ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.account_balances ADD COLUMN IF NOT EXISTS image_path TEXT;

INSERT INTO storage.buckets (id, name, public) VALUES ('account-icons', 'account-icons', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "account-icons public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'account-icons');

CREATE POLICY "account-icons own insert"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'account-icons' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "account-icons own update"
ON storage.objects FOR UPDATE
USING (bucket_id = 'account-icons' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "account-icons own delete"
ON storage.objects FOR DELETE
USING (bucket_id = 'account-icons' AND auth.uid()::text = (storage.foldername(name))[1]);
