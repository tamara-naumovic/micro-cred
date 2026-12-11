CREATE OR REPLACE FUNCTION public.eval_v2_sync_progress(_attempt_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE at public.evaluation_attempts; result text;
BEGIN
 SELECT * INTO at FROM public.evaluation_attempts WHERE id=_attempt_id FOR UPDATE;
 IF NOT FOUND OR NOT public.eval_owns_active_assignment(at.assignment_id) THEN RAISE EXCEPTION 'Unavailable evaluation attempt'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.evaluation_assignments a JOIN public.evaluation_campaigns c ON c.id=a.campaign_id WHERE a.id=at.assignment_id AND c.evaluation_mode='interaction_v2') THEN RAISE EXCEPTION 'Not interaction evaluation'; END IF;
 IF at.status IN ('in_progress','paused') THEN
 result:=public.eval_finalize_attempt_v2(_attempt_id);
 IF result='verified_success' AND at.status='in_progress' THEN
 UPDATE public.evaluation_attempts SET status='completed', ended_at=now(),
 active_duration_ms=active_duration_ms+CASE WHEN last_resumed_at IS NULL THEN 0 ELSE greatest(0,extract(epoch FROM (now()-last_resumed_at))*1000)::bigint END,
 last_resumed_at=NULL,updated_at=now() WHERE id=_attempt_id AND status='in_progress';
 INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata) VALUES(at.assignment_id,at.session_id,at.id,'scenario_completed','server',jsonb_build_object('completion_mode','automatic'));
 END IF;
 END IF;
 SELECT * INTO at FROM public.evaluation_attempts WHERE id=_attempt_id;
 RETURN jsonb_build_object('id',at.id,'status',at.status,'outcome',at.outcome,'auto_score_details',at.auto_score_details);
END $$;
REVOKE ALL ON FUNCTION public.eval_v2_sync_progress(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.eval_v2_sync_progress(uuid) TO authenticated;