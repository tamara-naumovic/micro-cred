DO $fix$ DECLARE def text;
BEGIN
 def:=pg_get_functiondef('public.eval_finalize_attempt_v2(uuid)'::regprocedure);
 def:=replace(def,$old$c3:=NOT EXISTS(SELECT 1 FROM public.evaluation_events er JOIN$old$, $new$c3:=EXISTS(SELECT 1 FROM public.evaluation_events er WHERE er.attempt_id=at.id AND er.source='server' AND er.event_type='credential_offer_rejected') AND NOT EXISTS(SELECT 1 FROM public.evaluation_events er JOIN$new$);
 def:=replace(def,$old$c2:=(SELECT count(*)>=2 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='setting_changed' AND e.metadata->>'field'='language');$old$,
 $new$c2:=EXISTS(SELECT 1 FROM public.evaluation_events e1 JOIN public.evaluation_events e2 ON e2.attempt_id=e1.attempt_id AND e2.occurred_at>e1.occurred_at AND e2.metadata->>'new_value'=e1.metadata->>'old_value' AND e2.metadata->>'old_value'=e1.metadata->>'new_value' WHERE e1.attempt_id=at.id AND e1.source='server' AND e2.source='server' AND e1.event_type='setting_changed' AND e2.event_type='setting_changed' AND e1.metadata->>'field'='language' AND e2.metadata->>'field'='language');$new$);
 def:=replace(def,$old$details:=jsonb_build_object('account_menu_clicked',c1,'logout_recorded',c2);$old$,
 $new$c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='account.signout' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch'))); details:=jsonb_build_object('account_menu_clicked',c1,'logout_recorded',c2,'signout_engaged',c3);$new$);
 EXECUTE def;
END $fix$;