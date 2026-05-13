CREATE TABLE public.quick_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  session_id UUID,
  name TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'sell',
  payment_method TEXT NOT NULL DEFAULT 'cash',
  note TEXT,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.quick_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "quick own all" ON public.quick_entries FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_quick_entries_user_date ON public.quick_entries (user_id, entry_date DESC);
CREATE INDEX idx_quick_entries_session ON public.quick_entries (session_id);