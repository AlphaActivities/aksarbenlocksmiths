-- Review only; apply after recovery functions and original finisher guard.
BEGIN;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_claim_mike_recovery(text,text,text,text) TO alpha_v2_mike_registrar_hd;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_confirm_mike_recovery_launch(text,text,text) TO alpha_v2_mike_registrar_hd;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_finish_mike_recovery(text,text,text,uuid,text,text) TO alpha_v2_mike_finisher_hd;
REVOKE EXECUTE ON FUNCTION engine_v2.command_center_claim_mike_recovery(text,text,text,text), engine_v2.command_center_confirm_mike_recovery_launch(text,text,text) FROM alpha_v2_mike_finisher_hd;
REVOKE EXECUTE ON FUNCTION engine_v2.command_center_finish_mike_recovery(text,text,text,uuid,text,text) FROM alpha_v2_mike_registrar_hd;
DO $check$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['alpha_v2_mike_registrar_hd','alpha_v2_mike_finisher_hd','anon','authenticated'] LOOP
 IF has_table_privilege(r,'engine_v2.mike_evidence_recovery_claims','INSERT,UPDATE,DELETE,TRUNCATE') THEN
 RAISE EXCEPTION 'Unexpected recovery table mutation privilege: %',r;
 END IF;
 IF has_function_privilege(r,'engine_v2.command_center_claim_mike_recovery(text,text,text,text)','EXECUTE') IS DISTINCT FROM (r='alpha_v2_mike_registrar_hd')
 OR has_function_privilege(r,'engine_v2.command_center_confirm_mike_recovery_launch(text,text,text)','EXECUTE') IS DISTINCT FROM (r='alpha_v2_mike_registrar_hd')
 OR has_function_privilege(r,'engine_v2.command_center_finish_mike_recovery(text,text,text,uuid,text,text)','EXECUTE') IS DISTINCT FROM (r='alpha_v2_mike_finisher_hd') THEN
 RAISE EXCEPTION 'Unexpected recovery capability: %',r;
 END IF;
 END LOOP;
END
$check$;
COMMIT;
