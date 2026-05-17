-- Extend cash_movements to track which account & counterparty for each movement
ALTER TABLE public.cash_movements
  ADD COLUMN IF NOT EXISTS account_key text,
  ADD COLUMN IF NOT EXISTS counter_account text,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'adjust';

-- category values: 'income' (টাকা এসেছে), 'expense' (টাকা গেছে), 'transfer' (এক অ্যাকাউন্ট থেকে আরেক), 'adjust' (পুরনো)

CREATE INDEX IF NOT EXISTS idx_cash_movements_user_created
  ON public.cash_movements (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_movements_category
  ON public.cash_movements (user_id, category, created_at DESC);
