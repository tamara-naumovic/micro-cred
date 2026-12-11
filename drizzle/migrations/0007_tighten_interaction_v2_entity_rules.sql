DO $fix$
DECLARE def text;
 old_e3 text:='c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source=''server'' AND e.event_type=''application_submitted'');';
 new_e3 text:='c3:=EXISTS(SELECT 1 FROM public.evaluation_events app JOIN public.evaluation_events sub ON sub.metadata->>''entity_id''=app.metadata->>''template_id'' WHERE app.attempt_id=at.id AND sub.attempt_id=at.id AND app.source=''server'' AND sub.source=''interaction_v2'' AND app.event_type=''application_submitted'' AND sub.event_type=''target_click'' AND sub.metadata->>''target_key''=''apply.submit'');';
 old_e6 text:='c3:=NOT EXISTS(SELECT 1 FROM public.evaluation_events ea JOIN public.evaluation_events er ON er.metadata->>''entity_id''=ea.metadata->>''entity_id'' WHERE ea.attempt_id=at.id AND er.attempt_id=at.id AND ea.event_type=''credential_offer_accepted'' AND er.event_type=''credential_offer_rejected'');';
 new_e6 text:='c3:=NOT EXISTS(SELECT 1 FROM public.evaluation_events er JOIN public.evaluation_events ea ON ea.metadata->>''entity_id''=er.metadata->>''entity_id'' JOIN public.evaluation_attempts aa ON aa.id=ea.attempt_id JOIN public.evaluation_scenarios sa ON sa.id=aa.scenario_id WHERE er.attempt_id=at.id AND er.event_type=''credential_offer_rejected'' AND aa.assignment_id=at.assignment_id AND sa.code=''E6A'' AND ea.source=''server'' AND ea.event_type=''credential_offer_accepted'');';
BEGIN
 def:=pg_get_functiondef('public.eval_finalize_attempt_v2(uuid)'::regprocedure);
 IF position(old_e3 IN def)=0 OR position(old_e6 IN def)=0 THEN RAISE EXCEPTION 'Expected v2 rules were not found'; END IF;
 def:=replace(def,old_e3,new_e3);
 def:=replace(def,old_e6,new_e6);
 EXECUTE def;
END $fix$;
