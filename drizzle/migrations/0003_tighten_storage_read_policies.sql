CREATE OR REPLACE FUNCTION public.can_read_qa_document(_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_platform_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.templates t
      WHERE (t.qa_document_path = _path OR _path = ANY(t.qa_document_paths))
        AND (t.status = 'active' OR public.is_org_member(auth.uid(), t.issuer_id))
    )
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_qa_document(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_qa_document(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_read_accreditation_document(_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organizations o WHERE o.accreditation_document_url = _path)
    OR (auth.uid() IS NOT NULL AND (
      public.is_platform_admin(auth.uid())
      OR public.has_role_in_org(auth.uid(), 'issuer_admin', ((storage.foldername(_path))[1])::uuid)
    ))
$$;
GRANT EXECUTE ON FUNCTION public.can_read_accreditation_document(text) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS qa_docs_authenticated_read ON storage.objects;
CREATE POLICY qa_docs_scoped_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'qa-documents' AND public.can_read_qa_document(name));

DROP POLICY IF EXISTS accreditation_docs_read_all ON storage.objects;
CREATE POLICY accreditation_docs_scoped_read ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'accreditation-docs' AND public.can_read_accreditation_document(name));