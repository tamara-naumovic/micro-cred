DO $$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('public.eval_v2_sync_progress(uuid)'::regprocedure);
 def:=replace(def,$old$c.evaluation_mode='interaction_v2'$old$,$new$c.evaluation_mode='interaction_v2' AND c.status='active'$new$);
 EXECUTE def;
END $$;
CREATE OR REPLACE FUNCTION public.eval_keep_automatic_completion() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF OLD.status='completed' AND OLD.outcome_source='server_interaction_v2' AND OLD.outcome='verified_success' THEN
 NEW.status:=OLD.status; NEW.ended_at:=OLD.ended_at; NEW.active_duration_ms:=OLD.active_duration_ms; NEW.last_resumed_at:=OLD.last_resumed_at;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER eval_keep_automatic_completion BEFORE UPDATE ON public.evaluation_attempts FOR EACH ROW EXECUTE FUNCTION public.eval_keep_automatic_completion();