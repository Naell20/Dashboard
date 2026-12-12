 ALTER TABLE public.billing_monitoring
  ADD COLUMN IF NOT EXISTS clear_due_date date,
  ADD COLUMN IF NOT EXISTS clear_reminder_sent_for date;

CREATE INDEX IF NOT EXISTS billing_monitoring_clear_due_date_idx
  ON public.billing_monitoring (clear_due_date)
  WHERE clear_due_date IS NOT NULL AND deal_status = 'DEAL';

CREATE OR REPLACE FUNCTION public.reset_clear_reminder_on_due_date_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.clear_due_date IS DISTINCT FROM OLD.clear_due_date THEN
    NEW.clear_reminder_sent_for := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS billing_monitoring_reset_clear_reminder ON public.billing_monitoring;

CREATE TRIGGER billing_monitoring_reset_clear_reminder
BEFORE UPDATE OF clear_due_date ON public.billing_monitoring
FOR EACH ROW
EXECUTE FUNCTION public.reset_clear_reminder_on_due_date_change();