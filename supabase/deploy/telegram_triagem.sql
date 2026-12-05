BEGIN;

CREATE TABLE public.triagens_telegram (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_hash bytea NOT NULL UNIQUE,
  received_at timestamptz NOT NULL,
  tipo text CHECK (tipo IN ('duvida', 'reclamacao', 'solicitacao', 'urgencia')),
  categoria text NOT NULL CHECK (categoria IN (
    'copia_chave', 'troca_fechadura', 'abertura_residencial', 'abertura_automotiva', 'cadeado', 'outro'
  )),
  tem_foto boolean NOT NULL,
  revisao_pendente boolean NOT NULL,
  impressao_evento bytea NOT NULL
);

CREATE INDEX triagens_telegram_ordem ON public.triagens_telegram (received_at DESC, id DESC);

ALTER TABLE public.triagens_telegram ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.triagens_telegram FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT (id, received_at, tipo, categoria, tem_foto, revisao_pendente)
  ON public.triagens_telegram TO authenticated;
GRANT SELECT, INSERT ON public.triagens_telegram TO service_role;
CREATE POLICY triagens_leitura_comercial ON public.triagens_telegram FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.usuarios AS u
    WHERE u.id = (SELECT auth.uid()) AND u.ativo AND u.papel IN ('proprietario', 'auxiliar')
  ));

CREATE FUNCTION public.registrar_triagem_telegram(p_evento jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
DECLARE
  v_evento_hash bytea := pg_catalog.sha256(pg_catalog.convert_to(p_evento ->> 'event_id', 'UTF8'));
  v_tipo text := p_evento #>> '{ai_suggestion,tipo}';
  v_categoria text := p_evento #>> '{ai_suggestion,category}';
  v_foto boolean := (p_evento #>> '{message,kind}') = 'photo';
  v_revisao boolean := COALESCE(v_foto OR v_tipo IN ('urgencia', 'reclamacao'), false);
  v_impressao bytea := pg_catalog.sha256(pg_catalog.convert_to(p_evento::text, 'UTF8'));
  v_saved public.triagens_telegram%ROWTYPE;
BEGIN
  INSERT INTO public.triagens_telegram (evento_hash, received_at, tipo, categoria, tem_foto, revisao_pendente, impressao_evento)
  VALUES (v_evento_hash, (p_evento ->> 'received_at')::timestamptz, v_tipo, v_categoria, v_foto, v_revisao, v_impressao)
  ON CONFLICT (evento_hash) DO NOTHING
  RETURNING * INTO v_saved;

  IF NOT FOUND THEN
    SELECT * INTO STRICT v_saved FROM public.triagens_telegram WHERE evento_hash = v_evento_hash;
    IF v_saved.impressao_evento IS DISTINCT FROM v_impressao THEN
      RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Chave de idempotência reutilizada com outro conteúdo.';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'resultado', 'registrado',
    'triagem_id', v_saved.id,
    'revisao_pendente', v_saved.revisao_pendente
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.registrar_triagem_telegram(jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.registrar_triagem_telegram(jsonb) TO service_role;

COMMIT;
