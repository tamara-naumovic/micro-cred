CREATE OR REPLACE FUNCTION public.eval_record_logout()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RETURN; END IF;
 PERFORM public.eval_record_verified(auth.uid(),'E11','logout_completed',true);
 PERFORM public.eval_v2_record_business(auth.uid(),'E11','logout_completed',NULL,'{}'::jsonb);
END $$;
GRANT EXECUTE ON FUNCTION public.eval_record_logout() TO authenticated;
