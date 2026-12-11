ALTER TABLE public.evaluation_campaigns ADD COLUMN IF NOT EXISTS evaluation_mode text NOT NULL DEFAULT 'standard';
ALTER TABLE public.evaluation_attempts ADD COLUMN IF NOT EXISTS auto_score_details jsonb;
COMMENT ON COLUMN public.evaluation_campaigns.evaluation_mode IS 'standard preserves the original evaluation; interaction_v2 enables semantic hover/click/focus tracking and automatic scoring.';
COMMENT ON COLUMN public.evaluation_attempts.auto_score_details IS 'Server-generated Evaluation v2 checklist; contains no free text or account identifiers.';

CREATE OR REPLACE FUNCTION public.eval_guard_campaign_mode()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.evaluation_mode IS DISTINCT FROM OLD.evaluation_mode AND EXISTS (
    SELECT 1 FROM public.evaluation_attempts at JOIN public.evaluation_assignments a ON a.id=at.assignment_id WHERE a.campaign_id=OLD.id
  ) THEN RAISE EXCEPTION 'Evaluation mode cannot change after attempts exist'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS eval_guard_campaign_mode ON public.evaluation_campaigns;
CREATE TRIGGER eval_guard_campaign_mode BEFORE UPDATE ON public.evaluation_campaigns FOR EACH ROW EXECUTE FUNCTION public.eval_guard_campaign_mode();

CREATE OR REPLACE FUNCTION public.eval_guard_attempt_outcome()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    IF TG_OP='INSERT' THEN
      NEW.outcome:='not_assessed'; NEW.outcome_source:=NULL; NEW.verification_rule:=NULL; NEW.auto_score_details:=NULL; RETURN NEW;
    END IF;
    NEW.verification_rule:=OLD.verification_rule; NEW.auto_score_details:=OLD.auto_score_details;
    IF OLD.outcome_source IN ('server','server_interaction_v2') OR NEW.outcome NOT IN ('self_reported_success','not_assessed') THEN
      NEW.outcome:=OLD.outcome; NEW.outcome_source:=OLD.outcome_source;
    ELSIF NEW.outcome='self_reported_success' THEN NEW.outcome_source:='self_report';
    ELSE NEW.outcome_source:=CASE WHEN OLD.outcome='not_assessed' THEN OLD.outcome_source ELSE NULL END;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.eval_record_verified(_user_id uuid,_code text,_event text,_success boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT at.id AS attempt_id,at.session_id,at.assignment_id FROM public.evaluation_attempts at
    JOIN public.evaluation_assignments a ON a.id=at.assignment_id JOIN public.evaluation_campaigns c ON c.id=a.campaign_id
    JOIN public.evaluation_scenarios s ON s.id=at.scenario_id
    WHERE a.user_id=_user_id AND a.enabled AND a.consent_status='accepted' AND c.status='active' AND c.evaluation_mode='standard'
      AND s.code=_code AND at.status IN ('in_progress','paused') LOOP
    INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)
      VALUES(r.assignment_id,r.session_id,r.attempt_id,_event,'server',jsonb_build_object('scenario_code',_code));
    IF _success THEN UPDATE public.evaluation_attempts SET outcome='verified_success',outcome_source='server',
      verification_rule=coalesce(verification_rule,_code||':'||_event),not_assessed_reason=NULL,updated_at=now()
      WHERE id=r.attempt_id AND outcome<>'verified_success'; END IF;
  END LOOP;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'eval_record_verified failed: %',SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.eval_v2_record_business(_user_id uuid,_code text,_event text,_entity_id uuid DEFAULT NULL,_details jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT at.id AS attempt_id,at.session_id,at.assignment_id FROM public.evaluation_attempts at
    JOIN public.evaluation_assignments a ON a.id=at.assignment_id JOIN public.evaluation_campaigns c ON c.id=a.campaign_id
    JOIN public.evaluation_scenarios s ON s.id=at.scenario_id
    WHERE a.user_id=_user_id AND a.enabled AND a.consent_status='accepted' AND c.status='active' AND c.evaluation_mode='interaction_v2'
      AND s.version='v2' AND s.code=_code AND at.status IN ('in_progress','paused') LOOP
    INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)
      VALUES(r.assignment_id,r.session_id,r.attempt_id,_event,'server',jsonb_build_object('scenario_code',_code,'entity_id',_entity_id)||coalesce(_details,'{}'::jsonb));
  END LOOP;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'eval_v2_record_business failed: %',SQLERRM;
END $$;
REVOKE ALL ON FUNCTION public.eval_v2_record_business(uuid,text,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.eval_on_application_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN BEGIN
  PERFORM public.eval_record_verified(NEW.earner_id,'E3','application_submitted',true);
  PERFORM public.eval_v2_record_business(NEW.earner_id,'E3','application_submitted',NEW.id,jsonb_build_object('template_id',NEW.template_id));
EXCEPTION WHEN OTHERS THEN NULL; END; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.eval_on_credential_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE had_disable boolean;
BEGIN BEGIN
  IF OLD.accepted_at IS NULL AND NEW.accepted_at IS NOT NULL THEN
    PERFORM public.eval_record_verified(NEW.earner_id,'E6A','credential_offer_accepted',true);
    PERFORM public.eval_v2_record_business(NEW.earner_id,'E6A','credential_offer_accepted',NEW.id); END IF;
  IF OLD.rejected_at IS NULL AND NEW.rejected_at IS NOT NULL THEN
    PERFORM public.eval_record_verified(NEW.earner_id,'E6B','credential_offer_rejected',true);
    PERFORM public.eval_v2_record_business(NEW.earner_id,'E6B','credential_offer_rejected',NEW.id,jsonb_build_object('has_reason',coalesce(btrim(NEW.rejection_reason),'')<>'')); END IF;
  IF OLD.share_is_public AND NOT NEW.share_is_public THEN
    PERFORM public.eval_record_verified(NEW.earner_id,'E7B','public_visibility_disabled',false);
    PERFORM public.eval_v2_record_business(NEW.earner_id,'E7B','public_visibility_disabled',NEW.id);
  ELSIF NOT OLD.share_is_public AND NEW.share_is_public THEN
    SELECT EXISTS(SELECT 1 FROM public.evaluation_events e JOIN public.evaluation_attempts at ON at.id=e.attempt_id
      JOIN public.evaluation_assignments a ON a.id=at.assignment_id JOIN public.evaluation_campaigns c ON c.id=a.campaign_id
      JOIN public.evaluation_scenarios s ON s.id=at.scenario_id WHERE a.user_id=NEW.earner_id AND c.evaluation_mode='standard'
      AND s.code='E7B' AND at.status IN ('in_progress','paused') AND e.event_type='public_visibility_disabled') INTO had_disable;
    PERFORM public.eval_record_verified(NEW.earner_id,'E7B','public_visibility_enabled',coalesce(had_disable,false));
    PERFORM public.eval_v2_record_business(NEW.earner_id,'E7B','public_visibility_enabled',NEW.id); END IF;
  IF OLD.share_show_grade IS DISTINCT FROM NEW.share_show_grade OR OLD.share_show_skills IS DISTINCT FROM NEW.share_show_skills
    OR OLD.share_show_source IS DISTINCT FROM NEW.share_show_source OR OLD.share_show_expiry IS DISTINCT FROM NEW.share_show_expiry
    OR OLD.share_show_level IS DISTINCT FROM NEW.share_show_level THEN
    PERFORM public.eval_record_verified(NEW.earner_id,'E7A','visibility_updated',false); END IF;
  IF OLD.share_show_grade IS DISTINCT FROM NEW.share_show_grade THEN
    PERFORM public.eval_v2_record_business(NEW.earner_id,'E7A','visibility_updated',NEW.id,
      jsonb_build_object('field','share_show_grade','old_value',OLD.share_show_grade,'new_value',NEW.share_show_grade)); END IF;
EXCEPTION WHEN OTHERS THEN NULL; END; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.eval_on_notification_read() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN BEGIN IF NOT OLD.read AND NEW.read AND NEW.for_user_id IS NOT NULL THEN
  PERFORM public.eval_record_verified(NEW.for_user_id,'E10','notification_marked_read',false);
  PERFORM public.eval_v2_record_business(NEW.for_user_id,'E10','notification_marked_read',NEW.id);
END IF; EXCEPTION WHEN OTHERS THEN NULL; END; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.eval_on_profile_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN BEGIN
  IF OLD.language IS DISTINCT FROM NEW.language OR OLD.display_name IS DISTINCT FROM NEW.display_name OR OLD.about IS DISTINCT FROM NEW.about OR OLD.country IS DISTINCT FROM NEW.country THEN
    PERFORM public.eval_record_verified(NEW.id,'E10','setting_changed',false); END IF;
  IF OLD.language IS DISTINCT FROM NEW.language THEN
    PERFORM public.eval_v2_record_business(NEW.id,'E10','setting_changed',NEW.id,jsonb_build_object('field','language','old_value',OLD.language,'new_value',NEW.language)); END IF;
EXCEPTION WHEN OTHERS THEN NULL; END; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.eval_record_share_visit(_kind text,_token text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner uuid; entity uuid;
BEGIN
  IF _kind='credential' THEN
    SELECT earner_id,id INTO owner,entity FROM public.credentials WHERE share_token=_token AND share_is_public;
    IF owner IS NOT NULL THEN PERFORM public.eval_record_verified(owner,'E8','share_link_visited',true);
      PERFORM public.eval_v2_record_business(owner,'E8','share_link_visited',entity); END IF;
  ELSIF _kind='profile' THEN
    SELECT id INTO owner,entity FROM public.profiles WHERE share_token=_token;
    IF owner IS NOT NULL THEN PERFORM public.eval_record_verified(owner,'E9','share_link_visited',true);
      PERFORM public.eval_v2_record_business(owner,'E9','share_link_visited',entity); END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.eval_v2_record_interaction(_attempt_id uuid,_target_key text,_interaction text,_duration_ms integer,_route_key text,_input_modality text,_entity_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE at public.evaluation_attempts; a public.evaluation_assignments; c public.evaluation_campaigns; code text; allowed text[]; entity_targets text[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO at FROM public.evaluation_attempts WHERE id=_attempt_id; IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
  SELECT * INTO a FROM public.evaluation_assignments WHERE id=at.assignment_id AND user_id=auth.uid();
  IF NOT FOUND OR NOT a.enabled OR a.consent_status<>'accepted' OR at.status<>'in_progress' THEN RAISE EXCEPTION 'Inactive attempt'; END IF;
  SELECT * INTO c FROM public.evaluation_campaigns WHERE id=a.campaign_id;
  IF c.status<>'active' OR c.evaluation_mode<>'interaction_v2' THEN RAISE EXCEPTION 'Not an active v2 attempt'; END IF;
  SELECT s.code INTO code FROM public.evaluation_scenarios s WHERE s.id=at.scenario_id AND s.version='v2';
  allowed:=CASE code
    WHEN 'E1' THEN ARRAY['dashboard.metric.active','nav.credentials','nav.applications','nav.profile']
    WHEN 'E2' THEN ARRAY['apply.template.details','template.issuer','template.prerequisites']
    WHEN 'E3' THEN ARRAY['apply.template.select','apply.template.continue','apply.submit']
    WHEN 'E4' THEN ARRAY['applications.item','application.status','application.timeline']
    WHEN 'E5' THEN ARRAY['credential.details','credential.issuer','credential.status']
    WHEN 'E6A' THEN ARRAY['credentials.tab.pending','credential.pending','credential.accept']
    WHEN 'E6B' THEN ARRAY['credentials.tab.pending','credential.pending','credential.reject','credential.reject.confirm']
    WHEN 'E7A' THEN ARRAY['credential.visibility.grade','credential.share.open']
    WHEN 'E7B' THEN ARRAY['credential.visibility.public','credential.share.open']
    WHEN 'E8' THEN ARRAY['credential.share.dialog','share.copy','credential.share.open']
    WHEN 'E9' THEN ARRAY['profile.share','share.copy','profile.preview']
    WHEN 'E10' THEN ARRAY['notification.item','settings.language','settings.language.option']
    WHEN 'E11' THEN ARRAY['account.menu','account.signout'] ELSE ARRAY[]::text[] END;
  IF code IS NULL OR NOT _target_key=ANY(allowed) THEN RAISE EXCEPTION 'Target not allowed'; END IF;
  IF _interaction NOT IN ('click','hover','focus','touch') THEN RAISE EXCEPTION 'Invalid interaction'; END IF;
  IF _interaction IN ('hover','focus') AND (_duration_ms<800 OR _duration_ms>30000) THEN RAISE EXCEPTION 'Invalid duration'; END IF;
  IF _interaction IN ('click','touch') AND _duration_ms<>0 THEN RAISE EXCEPTION 'Invalid duration'; END IF;
  IF _route_key NOT IN ('dashboard','apply','template_detail','applications','credentials','credential_detail','profile','notifications','settings') THEN RAISE EXCEPTION 'Invalid route'; END IF;
  IF _input_modality NOT IN ('mouse','keyboard','touch') THEN RAISE EXCEPTION 'Invalid modality'; END IF;
  entity_targets:=ARRAY['apply.template.details','apply.template.select','apply.template.continue','apply.submit','applications.item','credential.details','credential.pending','credential.accept','credential.reject','credential.reject.confirm','credential.visibility.grade','credential.visibility.public','credential.share.dialog','credential.share.open'];
  IF _target_key=ANY(entity_targets) AND _entity_id IS NULL THEN RAISE EXCEPTION 'Entity required'; END IF;
  IF _entity_id IS NOT NULL THEN
    IF code IN ('E2','E3') AND NOT EXISTS(SELECT 1 FROM public.templates t JOIN public.earner_institutions ei ON ei.organization_id=t.issuer_id WHERE t.id=_entity_id AND t.status='active' AND ei.earner_id=auth.uid()) THEN RAISE EXCEPTION 'Invalid template'; END IF;
    IF code='E4' AND NOT EXISTS(SELECT 1 FROM public.applications WHERE id=_entity_id AND earner_id=auth.uid()) THEN RAISE EXCEPTION 'Invalid application'; END IF;
    IF code IN ('E5','E6A','E6B','E7A','E7B','E8') AND NOT EXISTS(SELECT 1 FROM public.credentials WHERE id=_entity_id AND earner_id=auth.uid()) THEN RAISE EXCEPTION 'Invalid credential'; END IF;
  END IF;
  INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)
    VALUES(at.assignment_id,at.session_id,at.id,'target_'||_interaction,'interaction_v2',jsonb_build_object('scenario_code',code,'target_key',_target_key,'interaction',_interaction,'duration_ms',_duration_ms,'route_key',_route_key,'input_modality',_input_modality,'entity_id',_entity_id));
END $$;
GRANT EXECUTE ON FUNCTION public.eval_v2_record_interaction(uuid,text,text,integer,text,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.eval_v2_record_public_interaction(_token text,_target_key text,_interaction text,_duration_ms integer,_input_modality text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE owner uuid;
BEGIN
  IF _target_key<>'profile.public.count' OR _interaction NOT IN ('hover','focus','click','touch') THEN RETURN; END IF;
  IF _interaction IN ('hover','focus') AND (_duration_ms<800 OR _duration_ms>30000) THEN RETURN; END IF;
  SELECT id INTO owner FROM public.profiles WHERE share_token=_token; IF owner IS NULL THEN RETURN; END IF;
  INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)
    SELECT a.id,at.session_id,at.id,'target_'||_interaction,'public_interaction_v2',jsonb_build_object('scenario_code','E9','target_key',_target_key,'interaction',_interaction,'duration_ms',_duration_ms,'route_key','public_profile','input_modality',_input_modality)
    FROM public.evaluation_assignments a JOIN public.evaluation_campaigns c ON c.id=a.campaign_id
    JOIN public.evaluation_attempts at ON at.assignment_id=a.id JOIN public.evaluation_scenarios s ON s.id=at.scenario_id
    WHERE a.user_id=owner AND a.enabled AND a.consent_status='accepted' AND c.status='active' AND c.evaluation_mode='interaction_v2'
      AND s.version='v2' AND s.code='E9' AND at.status='in_progress';
EXCEPTION WHEN OTHERS THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.eval_v2_record_public_interaction(text,text,text,integer,text) TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.eval_v2_record_public_verification(_token text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner uuid; entity uuid;
BEGIN
  SELECT earner_id,id INTO owner,entity FROM public.credentials WHERE share_token=_token AND share_is_public;
  IF owner IS NOT NULL THEN PERFORM public.eval_v2_record_business(owner,'E8','public_verification_completed',entity); END IF;
EXCEPTION WHEN OTHERS THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.eval_v2_record_public_verification(text) TO anon,authenticated;
