CREATE OR REPLACE FUNCTION public.convert_client_demo(_sample_id uuid, _organization_id uuid, _notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.sample_tournaments%ROWTYPE; t public.tournaments%ROWTYPE; owner_id uuid; held boolean;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
 SELECT * INTO s FROM public.sample_tournaments WHERE id=_sample_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sample not found'; END IF;
 SELECT * INTO t FROM public.tournaments WHERE client_sample_id=s.id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Open the sample dashboard first'; END IF;
 -- A real event still sitting in its TeeVents holding organization can be handed over later.
 held := t.is_converted_from_sample AND EXISTS(SELECT 1 FROM public.organizations WHERE id=t.organization_id AND client_demo_sample_id=s.id);
 IF t.is_converted_from_sample AND NOT held THEN RAISE EXCEPTION 'Sample already converted'; END IF;

 IF _organization_id IS NULL THEN
  IF held THEN RAISE EXCEPTION 'This is already a real event held by TeeVents'; END IF;
  PERFORM set_config('teevents.client_demo_conversion',s.id::text,true);
  UPDATE public.tournaments SET is_converted_from_sample=true,is_sample=false,is_demo=false,sample_converted_at=now(),site_published=false,registration_open=false,show_in_public_search=false,status='draft' WHERE id=t.id;
  UPDATE public.organizations SET name=t.title WHERE id=t.organization_id;
  UPDATE public.sample_tournaments SET conversion_status='converted',converted_at=now(),converted_tournament_id=t.id,conversion_notes=COALESCE(NULLIF(_notes,''),conversion_notes) WHERE id=s.id;
  RETURN jsonb_build_object('tournament_id',t.id,'organization_id',t.organization_id,'slug',t.slug);
 END IF;

 IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=_organization_id AND client_demo_sample_id IS NULL) THEN RAISE EXCEPTION 'Choose a client organization'; END IF;
 SELECT user_id INTO owner_id FROM public.org_members WHERE organization_id=_organization_id AND role='owner' ORDER BY created_at LIMIT 1;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'The client must have an organizer account before conversion'; END IF;

 IF held THEN
  -- Handoff of an event already made real: only ownership moves.
  UPDATE public.tournaments SET organization_id=_organization_id,sample_converted_to=owner_id WHERE id=t.id;
  UPDATE public.sample_tournaments SET conversion_notes=COALESCE(NULLIF(_notes,''),conversion_notes) WHERE id=s.id;
  RETURN jsonb_build_object('tournament_id',t.id,'organization_id',_organization_id,'slug',t.slug);
 END IF;

 PERFORM set_config('teevents.client_demo_conversion',s.id::text,true);
 UPDATE public.tournaments SET organization_id=_organization_id,is_converted_from_sample=true,is_sample=false,is_demo=false,is_pro=false,sample_converted_at=now(),sample_converted_to=owner_id,site_published=false,registration_open=false,show_in_public_search=false,status='draft' WHERE id=t.id;
 UPDATE public.sample_tournaments SET conversion_status='converted',converted_at=now(),converted_tournament_id=t.id,conversion_notes=_notes WHERE id=s.id;
 RETURN jsonb_build_object('tournament_id',t.id,'organization_id',_organization_id,'slug',t.slug);
END $function$;

CREATE OR REPLACE FUNCTION public.client_sample_site(_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT jsonb_build_object('id',t.id,'title',t.title,'slug',t.slug,'description',t.description,'description_html',t.description_html,'date',t.date,'end_date',t.end_date,'location',t.location,'course_name',t.course_name,'site_logo_url',t.site_logo_url,'site_hero_title',t.site_hero_title,'site_hero_subtitle',t.site_hero_subtitle,'site_hero_image_url',t.site_hero_image_url,'site_primary_color',t.site_primary_color,'site_secondary_color',t.site_secondary_color,'site_background_color',t.site_background_color,'site_text_color',t.site_text_color,'site_font_family',t.site_font_family,'site_show_logo',t.site_show_logo,'site_hero_opacity',t.site_hero_opacity,'site_hero_fit',t.site_hero_fit,'site_hero_position',t.site_hero_position,'site_hero_blur',t.site_hero_blur,'site_heading_font_size',t.site_heading_font_size,'site_body_font_size',t.site_body_font_size,'site_button_font_size',t.site_button_font_size,'site_button_radius',t.site_button_radius,'site_logo_position',t.site_logo_position,'site_title_position',t.site_title_position,'site_button_position',t.site_button_position,'template',t.template,'schedule_info',t.schedule_info,'schedule_info_html',t.schedule_info_html,'registration_fee_cents',t.registration_fee_cents,'scoring_format',t.scoring_format,'public_tabs',t.public_tabs,'public_tabs_order',t.public_tabs_order,'public_section_titles',t.public_section_titles,'registration_open',false,'site_published',false,'live_leaderboard_enabled',false,'foursome_registration',t.foursome_registration,'max_group_size',t.max_group_size,'contact_email',t.contact_email,'contact_phone',t.contact_phone,'show_countdown',t.show_countdown,'countdown_style',t.countdown_style)
 || jsonb_build_object('registration_intro_html',t.registration_intro_html,'registration_promo_html',t.registration_promo_html,'donation_prompt_enabled',t.donation_prompt_enabled,'donation_prompt_title',t.donation_prompt_title,'donation_prompt_description',t.donation_prompt_description,'donation_preset_amounts',t.donation_preset_amounts,'donation_allow_custom',t.donation_allow_custom,'donation_custom_label',t.donation_custom_label,'site_style_overrides',t.site_style_overrides)
 || jsonb_build_object('photos', COALESCE((
   SELECT jsonb_agg(jsonb_build_object('id', p.id, 'image_url', p.image_url, 'caption', p.caption) ORDER BY p.sort_order, p.id)
   FROM public.tournament_photos p
   WHERE p.tournament_id = t.id
 ), '[]'::jsonb))
 FROM public.sample_tournaments s JOIN public.tournaments t ON t.client_sample_id=s.id
 WHERE s.unique_slug=_slug
   AND (NOT t.is_converted_from_sample
        OR EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=t.organization_id AND o.client_demo_sample_id=s.id));
$function$;