-- Add customer photo + signature
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS photo_path text;

-- Add signature to ledger payment entries (for receipt proof)
ALTER TABLE public.customer_ledger
  ADD COLUMN IF NOT EXISTS signature_url text,
  ADD COLUMN IF NOT EXISTS signature_path text;

-- Product category
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general';

CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category);