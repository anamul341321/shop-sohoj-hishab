
-- business_sessions
CREATE TABLE public.business_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'open',
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_user_date ON public.business_sessions(user_id, session_date DESC);
ALTER TABLE public.business_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sessions own all" ON public.business_sessions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- session_balances (opening + closing per provider)
CREATE TABLE public.session_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES public.business_sessions(id) ON DELETE CASCADE,
  kind text NOT NULL,            -- opening | closing
  provider text NOT NULL,        -- cash | bkash | nagad | rocket | upay | other
  amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, kind, provider)
);
ALTER TABLE public.session_balances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "balances own all" ON public.session_balances FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- sales
CREATE TABLE public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_id uuid REFERENCES public.business_sessions(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  qty numeric NOT NULL DEFAULT 1,
  sell_rate numeric NOT NULL DEFAULT 0,
  buy_rate numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'cash',  -- cash|bkash|nagad|rocket|upay|other
  note text,
  sold_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sales_user_date ON public.sales(user_id, sold_at DESC);
CREATE INDEX idx_sales_session ON public.sales(session_id);
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sales own all" ON public.sales FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- link existing tables to sessions
ALTER TABLE public.mobile_banking_transactions ADD COLUMN session_id uuid REFERENCES public.business_sessions(id) ON DELETE SET NULL;
ALTER TABLE public.b2b_transactions ADD COLUMN session_id uuid REFERENCES public.business_sessions(id) ON DELETE SET NULL;
ALTER TABLE public.cash_movements ADD COLUMN session_id uuid REFERENCES public.business_sessions(id) ON DELETE SET NULL;
