-- Somente em uma base descartável com a fixture de perfis e a migração de triagem.
BEGIN;

INSERT INTO auth.users (id) VALUES
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003');
INSERT INTO public.usuarios (id, nome, papel, ativo) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Proprietário de teste', 'proprietario', true),
  ('10000000-0000-4000-8000-000000000002', 'Técnico de teste', 'tecnico', true),
  ('10000000-0000-4000-8000-000000000003', 'Auxiliar inativo', 'auxiliar', false);

SET LOCAL ROLE service_role;
DO $check$
DECLARE
  evento jsonb := '{"event_id":"telegram:demo:1000:1234","received_at":"2026-12-04T21:00:00Z","message":{"kind":"text"},"ai_suggestion":{"tipo":"urgencia","category":"abertura_residencial"}}';
  recibo jsonb;
BEGIN
  recibo := public.registrar_triagem_telegram(evento);
  IF recibo ->> 'resultado' <> 'registrado' OR (recibo ->> 'revisao_pendente')::boolean IS NOT TRUE
      OR recibo IS DISTINCT FROM public.registrar_triagem_telegram(evento) THEN
    RAISE EXCEPTION 'Recibo inválido ou repetição não idempotente';
  END IF;
  BEGIN
    PERFORM public.registrar_triagem_telegram(jsonb_set(evento, '{ai_suggestion,tipo}', '"duvida"'));
    RAISE EXCEPTION 'A chave foi reutilizada com outro conteúdo';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $check$;
RESET ROLE;

SET LOCAL ROLE authenticated;
DO $check$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
  IF (SELECT count(id) FROM public.triagens_telegram WHERE categoria = 'abertura_residencial') <> 1 THEN
    RAISE EXCEPTION 'O proprietário não encontrou uma única triagem';
  END IF;
  IF has_column_privilege(current_user, 'public.triagens_telegram', 'evento_hash', 'select') OR
     has_function_privilege(current_user, 'public.registrar_triagem_telegram(jsonb)', 'execute') THEN
    RAISE EXCEPTION 'Permissões excessivas para o painel';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
  IF EXISTS (SELECT id FROM public.triagens_telegram) THEN RAISE EXCEPTION 'Técnico recebeu triagem'; END IF;
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
  IF EXISTS (SELECT id FROM public.triagens_telegram) THEN RAISE EXCEPTION 'Perfil inativo recebeu triagem'; END IF;
END $check$;
RESET ROLE;

DO $check$
BEGIN
  IF has_column_privilege('anon', 'public.triagens_telegram', 'id', 'select') OR
     has_function_privilege('anon', 'public.registrar_triagem_telegram(jsonb)', 'execute') THEN
    RAISE EXCEPTION 'Acesso anônimo à triagem';
  END IF;
END $check$;

ROLLBACK;
