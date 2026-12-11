REVOKE ALL ON FUNCTION public.eval_v2_record_public_verification(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.eval_v2_record_public_verification(text) TO service_role;
REVOKE ALL ON FUNCTION public.eval_finalize_attempt_v2(uuid),public.eval_v2_record_interaction(uuid,text,text,integer,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.eval_finalize_attempt_v2(uuid),public.eval_v2_record_interaction(uuid,text,text,integer,text,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.eval_guard_v2_attempt() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE mode text; version text;
BEGIN
 SELECT c.evaluation_mode INTO mode FROM public.evaluation_assignments a JOIN public.evaluation_campaigns c ON c.id=a.campaign_id WHERE a.id=NEW.assignment_id;
 SELECT s.version INTO version FROM public.evaluation_scenarios s WHERE s.id=NEW.scenario_id;
 IF (mode='interaction_v2' AND version<>'interaction-v2') OR (mode='standard' AND version='interaction-v2') THEN RAISE EXCEPTION 'Scenario does not match campaign mode'; END IF;
 IF TG_OP='UPDATE' AND (NEW.assignment_id<>OLD.assignment_id OR NEW.scenario_id<>OLD.scenario_id OR NEW.session_id<>OLD.session_id OR NEW.started_at<>OLD.started_at) THEN RAISE EXCEPTION 'Attempt identity is immutable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.evaluation_sessions WHERE id=NEW.session_id AND assignment_id=NEW.assignment_id) THEN RAISE EXCEPTION 'Session does not match assignment'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER eval_guard_v2_attempt BEFORE INSERT OR UPDATE ON public.evaluation_attempts FOR EACH ROW EXECUTE FUNCTION public.eval_guard_v2_attempt();

DO $fix$ DECLARE def text;
BEGIN
 def:=pg_get_functiondef('public.eval_v2_record_interaction(uuid,text,text,integer,text,text,uuid)'::regprocedure);
 def:=replace(def,'IF _interaction NOT IN', 'IF _interaction IS NULL OR _duration_ms IS NULL OR _duration_ms<0 OR _target_key IS NULL OR _route_key IS NULL OR _input_modality IS NULL THEN RAISE EXCEPTION ''Invalid interaction data''; END IF; IF _interaction NOT IN');
 def:=replace(def,' INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)',
 ' IF (_target_key LIKE ''nav.%'' OR _target_key LIKE ''account.%'') THEN NULL;
 ELSIF (_target_key LIKE ''apply.%'' AND _route_key<>''apply'') OR (_target_key LIKE ''template.%'' AND _route_key<>''template_detail'')
 OR (_target_key LIKE ''application%'' AND _route_key<>''applications'') OR (_target_key LIKE ''credential.%'' AND _route_key NOT IN (''credentials'',''credential_detail''))
 OR (_target_key LIKE ''profile.%'' AND _route_key<>''profile'') OR (_target_key LIKE ''settings.%'' AND _route_key<>''settings'')
 OR (_target_key=''dashboard.metric.active'' AND _route_key<>''dashboard'') THEN RAISE EXCEPTION ''Target route mismatch''; END IF;
 IF EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source=''interaction_v2'' AND e.event_type=''target_''||_interaction
 AND e.metadata->>''target_key''=_target_key AND e.metadata->>''entity_id'' IS NOT DISTINCT FROM _entity_id::text AND e.occurred_at>now()-interval ''3 seconds'') THEN RETURN; END IF;
 INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)');
 EXECUTE def;
 def:=pg_get_functiondef('public.eval_v2_record_public_interaction(text,text,text,integer,text)'::regprocedure);
 def:=replace(def,'AND at.status=''in_progress''','AND at.status IN (''in_progress'',''paused'') AND NOT EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source=''public_interaction_v2'' AND e.event_type=''target_''||_interaction AND e.occurred_at>now()-interval ''3 seconds'')');
 def:=replace(def,' IF _target_key<>', ' IF _duration_ms IS NULL OR _duration_ms<0 OR _input_modality IS NULL OR _input_modality NOT IN (''mouse'',''keyboard'',''touch'') OR _interaction IS NULL THEN RETURN; END IF; IF _target_key<>');
 EXECUTE def;
END $fix$;
