ALTER TABLE public.billing_monitoring
  ADD COLUMN IF NOT EXISTS billing_month date;

UPDATE public.billing_monitoring
SET billing_month = date_trunc('month', timezone('Asia/Jakarta', now()))::date
WHERE billing_month IS NULL;

ALTER TABLE public.billing_monitoring
  ALTER COLUMN billing_month SET DEFAULT (date_trunc('month', timezone('Asia/Jakarta', now()))::date),
  ALTER COLUMN billing_month SET NOT NULL;

CREATE INDEX IF NOT EXISTS billing_monitoring_billing_month_idx
  ON public.billing_monitoring (billing_month);
