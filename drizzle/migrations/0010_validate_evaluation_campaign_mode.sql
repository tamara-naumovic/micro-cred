ALTER TABLE public.evaluation_campaigns ADD CONSTRAINT evaluation_campaign_mode_valid CHECK (evaluation_mode IN ('standard','interaction_v2'));
CREATE OR REPLACE FUNCTION public.eval_guard_campaign_mode() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.evaluation_mode='interaction_v2' AND NEW.version<>'interaction-v2' THEN RAISE EXCEPTION 'Evaluation v2 requires interaction scenarios'; END IF;
 IF NEW.evaluation_mode='standard' AND NEW.version='interaction-v2' THEN RAISE EXCEPTION 'Interaction scenarios require Evaluation v2 mode'; END IF;
 IF (NEW.evaluation_mode IS DISTINCT FROM OLD.evaluation_mode OR (OLD.evaluation_mode='interaction_v2' AND NEW.version IS DISTINCT FROM OLD.version)) AND EXISTS(SELECT 1 FROM public.evaluation_attempts at JOIN public.evaluation_assignments a ON a.id=at.assignment_id WHERE a.campaign_id=OLD.id) THEN RAISE EXCEPTION 'Evaluation mode cannot change after attempts exist'; END IF;
 RETURN NEW;
END $$;