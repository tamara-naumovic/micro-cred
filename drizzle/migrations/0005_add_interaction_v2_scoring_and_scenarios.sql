CREATE OR REPLACE FUNCTION public.eval_v2_record_business(_user_id uuid,_code text,_event text,_entity_id uuid DEFAULT NULL,_details jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r record;
BEGIN
 FOR r IN SELECT at.id AS attempt_id,at.session_id,at.assignment_id FROM public.evaluation_attempts at
  JOIN public.evaluation_assignments a ON a.id=at.assignment_id JOIN public.evaluation_campaigns c ON c.id=a.campaign_id JOIN public.evaluation_scenarios s ON s.id=at.scenario_id
  WHERE a.user_id=_user_id AND a.enabled AND a.consent_status='accepted' AND c.status='active' AND c.evaluation_mode='interaction_v2'
  AND s.version='interaction-v2' AND s.code=_code AND at.status IN ('in_progress','paused') LOOP
  INSERT INTO public.evaluation_events(assignment_id,session_id,attempt_id,event_type,source,metadata)
  VALUES(r.assignment_id,r.session_id,r.attempt_id,_event,'server',jsonb_build_object('scenario_code',_code,'entity_id',_entity_id)||coalesce(_details,'{}'::jsonb));
 END LOOP;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'eval_v2_record_business failed: %',SQLERRM; END $$;
REVOKE ALL ON FUNCTION public.eval_v2_record_business(uuid,text,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;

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
 SELECT s.code INTO code FROM public.evaluation_scenarios s WHERE s.id=at.scenario_id AND s.version='interaction-v2';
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
 FROM public.evaluation_assignments a JOIN public.evaluation_campaigns c ON c.id=a.campaign_id JOIN public.evaluation_attempts at ON at.assignment_id=a.id JOIN public.evaluation_scenarios s ON s.id=at.scenario_id
 WHERE a.user_id=owner AND a.enabled AND a.consent_status='accepted' AND c.status='active' AND c.evaluation_mode='interaction_v2'
 AND s.version='interaction-v2' AND s.code='E9' AND at.status='in_progress';
EXCEPTION WHEN OTHERS THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.eval_v2_record_public_interaction(text,text,text,integer,text) TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.eval_finalize_attempt_v2(_attempt_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE at public.evaluation_attempts; code text; uid uuid; mode text;
 c1 boolean:=false; c2 boolean:=false; c3 boolean:=false; c4 boolean:=false; details jsonb; missing text; res text;
BEGIN
 SELECT * INTO at FROM public.evaluation_attempts WHERE id=_attempt_id;
 IF NOT FOUND OR NOT public.eval_owns_assignment(at.assignment_id) THEN RAISE EXCEPTION 'Not found'; END IF;
 SELECT s.code,a.user_id,c.evaluation_mode INTO code,uid,mode FROM public.evaluation_scenarios s,
 public.evaluation_assignments a JOIN public.evaluation_campaigns c ON c.id=a.campaign_id WHERE s.id=at.scenario_id AND a.id=at.assignment_id;
 IF mode<>'interaction_v2' THEN RAISE EXCEPTION 'Not a v2 attempt'; END IF;
 IF at.outcome='verified_success' THEN RETURN at.outcome; END IF;
 IF code='E1' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='dashboard.metric.active' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='nav.credentials');
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='nav.applications');
  c4:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='nav.profile');
  details:=jsonb_build_object('active_metric_engaged',c1,'credentials_clicked',c2,'applications_clicked',c3,'profile_clicked',c4);
 ELSIF code='E2' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='apply.template.details');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='template.issuer' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='template.prerequisites' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  details:=jsonb_build_object('template_details_clicked',c1,'issuer_engaged',c2,'prerequisites_engaged',c3);
 ELSIF code='E3' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='apply.template.continue');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='apply.submit');
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='application_submitted');
  details:=jsonb_build_object('continue_clicked',c1,'submit_clicked',c2,'application_created',c3);
 ELSIF code='E4' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='applications.item');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='application.status' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='application.timeline' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  details:=jsonb_build_object('application_clicked',c1,'status_engaged',c2,'timeline_engaged',c3);
 ELSIF code='E5' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='credential.details');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='credential.issuer' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.metadata->>'target_key'='credential.status' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  details:=jsonb_build_object('details_clicked',c1,'issuer_engaged',c2,'status_engaged',c3);
 ELSIF code='E6A' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='credential.accept');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='credential_offer_accepted');
  details:=jsonb_build_object('accept_clicked',c1,'offer_accepted',c2);
 ELSIF code='E6B' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='credential.reject.confirm');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='credential_offer_rejected' AND coalesce((e.metadata->>'has_reason')::boolean,false));
  c3:=NOT EXISTS(SELECT 1 FROM public.evaluation_events ea JOIN public.evaluation_events er ON er.metadata->>'entity_id'=ea.metadata->>'entity_id' WHERE ea.attempt_id=at.id AND er.attempt_id=at.id AND ea.event_type='credential_offer_accepted' AND er.event_type='credential_offer_rejected');
  details:=jsonb_build_object('reject_confirmed',c1,'offer_rejected_with_reason',c2,'different_offer',c3);
 ELSIF code='E7A' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events ev1 JOIN public.evaluation_events ev2 ON ev2.metadata->>'entity_id'=ev1.metadata->>'entity_id' AND ev2.occurred_at>ev1.occurred_at WHERE ev1.attempt_id=at.id AND ev2.attempt_id=at.id AND ev1.source='server' AND ev2.source='server' AND ev1.event_type='visibility_updated' AND ev2.event_type='visibility_updated' AND ev1.metadata->>'field'='share_show_grade' AND ev2.metadata->>'field'='share_show_grade' AND ev1.metadata->>'new_value'='false' AND ev2.metadata->>'new_value'='true');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='credential.share.open');
  details:=jsonb_build_object('grade_hidden_and_restored',c1,'public_view_opened',c2);
 ELSIF code='E7B' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events ev1 JOIN public.evaluation_events ev2 ON ev2.metadata->>'entity_id'=ev1.metadata->>'entity_id' AND ev2.occurred_at>ev1.occurred_at WHERE ev1.attempt_id=at.id AND ev2.attempt_id=at.id AND ev1.source='server' AND ev2.source='server' AND ev1.event_type='public_visibility_disabled' AND ev2.event_type='public_visibility_enabled');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='credential.share.open');
  details:=jsonb_build_object('visibility_disabled_and_restored',c1,'public_view_opened',c2);
 ELSIF code='E8' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='share.copy');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='share_link_visited');
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='public_verification_completed');
  details:=jsonb_build_object('link_copied',c1,'link_visited',c2,'verification_completed',c3);
 ELSIF code='E9' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='share.copy');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='share_link_visited');
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='public_interaction_v2' AND e.metadata->>'target_key'='profile.public.count' AND (e.event_type IN ('target_hover','target_focus') OR (e.event_type='target_click' AND e.metadata->>'input_modality'='touch')));
  details:=jsonb_build_object('link_copied',c1,'profile_visited',c2,'public_count_engaged',c3);
 ELSIF code='E10' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='notification_marked_read');
  c2:=(SELECT count(*)>=2 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='setting_changed' AND e.metadata->>'field'='language');
  c3:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='settings.language');
  details:=jsonb_build_object('notification_read',c1,'language_changed_and_restored',c2,'settings_opened',c3);
 ELSIF code='E11' THEN
  c1:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='interaction_v2' AND e.event_type='target_click' AND e.metadata->>'target_key'='account.menu');
  c2:=EXISTS(SELECT 1 FROM public.evaluation_events e WHERE e.attempt_id=at.id AND e.source='server' AND e.event_type='logout_completed');
  details:=jsonb_build_object('account_menu_clicked',c1,'logout_recorded',c2);
 ELSE RAISE EXCEPTION 'Unknown v2 scenario'; END IF;
 SELECT string_agg(key,',' ORDER BY key) INTO missing FROM jsonb_each_text(details) WHERE value='false';
 IF missing IS NULL THEN res:='verified_success'; ELSIF EXISTS(SELECT 1 FROM jsonb_each_text(details) WHERE value='true') THEN res:='partial'; ELSE res:='not_assessed'; END IF;
 UPDATE public.evaluation_attempts SET outcome=res,outcome_source='server_interaction_v2',verification_rule=code||':interaction_v2_1',
 auto_score_details=jsonb_build_object('rule_version','interaction_v2_1','checks',details,'missing',coalesce(missing,'')),
 not_assessed_reason=CASE WHEN res='not_assessed' THEN 'missing:'||coalesce(missing,'all') ELSE NULL END,updated_at=now() WHERE id=at.id;
 RETURN res;
END $$;
GRANT EXECUTE ON FUNCTION public.eval_finalize_attempt_v2(uuid) TO authenticated;

INSERT INTO public.evaluation_scenarios
(role,code,title_en,title_sr,situation_en,situation_sr,steps_en,steps_sr,success_en,success_sr,success_rule_key,start_path,branch_group,version,sort_order)
SELECT role,code,title_en,title_sr,situation_en,situation_sr,
 CASE code
 WHEN 'E1' THEN ARRAY['Hover over Active credentials on the dashboard','Click My credentials in the left menu','Click Applications and then Public profile']
 WHEN 'E2' THEN ARRAY['Open New application','Click See more on an available card','Hover over Issuer and Prerequisites']
 WHEN 'E3' THEN ARRAY['Open New application and select an available template','Click Continue and review the selection','Click Apply']
 WHEN 'E4' THEN ARRAY['Open Applications and click one application','Hover over its status','Hover over its lifecycle timeline']
 WHEN 'E5' THEN ARRAY['Open My credentials and click Details','Hover over Issuer','Hover over Status']
 WHEN 'E6A' THEN ARRAY['Open the Pending tab','Locate an offered credential','Click Accept']
 WHEN 'E6B' THEN ARRAY['Open a different pending offer','Click Reject and enter a reason','Confirm the rejection']
 WHEN 'E7A' THEN ARRAY['Open credential details','Turn off Grade visibility and open the public view','Return and turn Grade visibility back on']
 WHEN 'E7B' THEN ARRAY['Turn off Public visibility','Open the public link','Return and turn Public visibility back on']
 WHEN 'E8' THEN ARRAY['Open credential details and click Share','Copy and open the link in a new tab','Click Verify on blockchain and wait for a result']
 WHEN 'E9' THEN ARRAY['Open Public profile and click Share','Copy and open the profile link','Hover over the public credential count']
 WHEN 'E10' THEN ARRAY['Open Notifications and click an unread notification','Open Settings and change the language','Wait for confirmation, then restore the original language']
 WHEN 'E11' THEN ARRAY['Click your name in the top-right corner','Hover over Sign out','Click Sign out'] END,
 CASE code
 WHEN 'E1' THEN ARRAY['Zadržite pokazivač nad karticom Aktivni kredencijali','U levom meniju kliknite Moji kredencijali','Kliknite Prijave, a zatim Javni profil']
 WHEN 'E2' THEN ARRAY['Otvorite Nova prijava','Kliknite Više na dostupnoj kartici','Zadržite pokazivač nad poljima Izdavalac i Uslovi']
 WHEN 'E3' THEN ARRAY['Otvorite Nova prijava i izaberite dostupan šablon','Kliknite Nastavi i pregledajte izbor','Kliknite Prijavi se']
 WHEN 'E4' THEN ARRAY['Otvorite Prijave i kliknite jednu prijavu','Zadržite pokazivač nad njenim statusom','Zadržite pokazivač nad vremenskom linijom']
 WHEN 'E5' THEN ARRAY['Otvorite Moji kredencijali i kliknite Detalji','Zadržite pokazivač nad poljem Izdavalac','Zadržite pokazivač nad poljem Status']
 WHEN 'E6A' THEN ARRAY['Otvorite karticu Na čekanju','Pronađite ponuđeni kredencijal','Kliknite Prihvati']
 WHEN 'E6B' THEN ARRAY['Otvorite drugu ponudu na čekanju','Kliknite Odbij i unesite razlog','Potvrdite odbijanje']
 WHEN 'E7A' THEN ARRAY['Otvorite detalje kredencijala','Isključite vidljivost ocene i otvorite javni prikaz','Vratite se i ponovo uključite vidljivost ocene']
 WHEN 'E7B' THEN ARRAY['Isključite Javnu vidljivost','Otvorite javni link','Vratite se i ponovo uključite Javnu vidljivost']
 WHEN 'E8' THEN ARRAY['Otvorite detalje kredencijala i kliknite Podeli','Kopirajte link i otvorite ga u novom tabu','Kliknite Proveri na blockchainu i sačekajte rezultat']
 WHEN 'E9' THEN ARRAY['Otvorite Javni profil i kliknite Podeli','Kopirajte i otvorite link profila','Zadržite pokazivač nad brojem javnih kredencijala']
 WHEN 'E10' THEN ARRAY['Otvorite Obaveštenja i kliknite nepročitano obaveštenje','Otvorite Podešavanja i promenite jezik','Sačekajte potvrdu, pa vratite početni jezik']
 WHEN 'E11' THEN ARRAY['Kliknite svoje ime u gornjem desnom uglu','Zadržite pokazivač nad opcijom Odjava','Kliknite Odjava'] END,
 CASE code
 WHEN 'E1' THEN 'The metric was engaged and all three named destinations were clicked.' WHEN 'E2' THEN 'Details were opened and both requested fields were engaged.'
 WHEN 'E3' THEN 'The required controls were used and a new application was saved.' WHEN 'E4' THEN 'An application was selected and its status and timeline were engaged.'
 WHEN 'E5' THEN 'Credential details were opened and both requested fields were engaged.' WHEN 'E6A' THEN 'Accept was clicked and the offer became accepted on the server.'
 WHEN 'E6B' THEN 'A different offer was rejected with a saved reason.' WHEN 'E7A' THEN 'The same grade setting was disabled and restored on the server.'
 WHEN 'E7B' THEN 'The same credential was made private and public again.' WHEN 'E8' THEN 'The link was copied and visited, and public verification completed.'
 WHEN 'E9' THEN 'The profile link was copied and visited, and its public count was engaged.' WHEN 'E10' THEN 'A notification was read and the language was changed and restored.'
 WHEN 'E11' THEN 'The account menu was used and logout was recorded on the server.' END,
 CASE code
 WHEN 'E1' THEN 'Pregledana je metrika i kliknuta su sva tri navedena odredišta.' WHEN 'E2' THEN 'Otvoreni su detalji i pregledana su oba tražena polja.'
 WHEN 'E3' THEN 'Korišćene su tražene kontrole i nova prijava je sačuvana.' WHEN 'E4' THEN 'Izabrana je prijava i pregledani su njen status i vremenska linija.'
 WHEN 'E5' THEN 'Otvoreni su detalji kredencijala i pregledana su oba tražena polja.' WHEN 'E6A' THEN 'Kliknuto je Prihvati i server je potvrdio prihvatanje ponude.'
 WHEN 'E6B' THEN 'Druga ponuda je odbijena uz sačuvan razlog.' WHEN 'E7A' THEN 'Ista postavka ocene je isključena i vraćena na serveru.'
 WHEN 'E7B' THEN 'Isti kredencijal je postao privatan, a zatim ponovo javan.' WHEN 'E8' THEN 'Link je kopiran i posećen, a javna provera je izvršena.'
 WHEN 'E9' THEN 'Link profila je kopiran i posećen, a broj javnih kredencijala je pregledan.' WHEN 'E10' THEN 'Obaveštenje je pročitano, a jezik je promenjen i vraćen.'
 WHEN 'E11' THEN 'Korišćen je korisnički meni i server je zabeležio odjavu.' END,
 'interaction_v2',CASE WHEN code IN ('E2','E3') THEN '/earner/apply' ELSE start_path END,branch_group,'interaction-v2',sort_order
FROM public.evaluation_scenarios WHERE version='v2';
