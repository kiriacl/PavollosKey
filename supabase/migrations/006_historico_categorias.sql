BEGIN;

SET LOCAL search_path = '';

ALTER TABLE public.atendimentos
    ADD COLUMN resultado_visita text,
    ADD CONSTRAINT atendimentos_resultado_visita_check CHECK (
        resultado_visita IS NULL
        OR (resultado_visita = 'somente_visita' AND status = 'encerrado')
        OR (resultado_visita = 'visita_cancelada' AND status = 'cancelado')
    );

CREATE INDEX atendimentos_resultado_visita_idx ON public.atendimentos (resultado_visita)
    WHERE resultado_visita IS NOT NULL;

-- O orçamento aprovado ou seu evento confirma o aceite. Uma ordem antiga também o comprova.
CREATE FUNCTION pavollos_admin.aprovacoes_historico(p_atendimento uuid)
RETURNS TABLE (atendimento_id uuid, ocorrido_em timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $aprovacoes$
    WITH evidencias AS (
        SELECT cotacao.atendimento_id,
            COALESCE(orcamento.aprovado_em, orcamento.atualizado_em) AS aprovacao_em,
            NULL::timestamptz AS ordem_em
        FROM public.orcamentos AS orcamento
        JOIN public.cotacoes AS cotacao ON cotacao.id = orcamento.cotacao_id
        WHERE orcamento.status = 'aprovado'
          AND (p_atendimento IS NULL OR cotacao.atendimento_id = p_atendimento)

        UNION ALL

        SELECT cotacao.atendimento_id, evento.ocorrido_em, NULL::timestamptz
        FROM public.historico_status AS evento
        JOIN public.orcamentos AS orcamento ON orcamento.id = evento.orcamento_id
        JOIN public.cotacoes AS cotacao ON cotacao.id = orcamento.cotacao_id
        WHERE evento.tipo_evento = 'status' AND evento.status_novo = 'aprovado'
          AND (p_atendimento IS NULL OR cotacao.atendimento_id = p_atendimento)

        UNION ALL

        SELECT cotacao.atendimento_id, NULL::timestamptz, ordem.criado_em
        FROM public.ordens_servico AS ordem
        JOIN public.itens_orcamento AS item ON item.id = ordem.item_orcamento_id
        JOIN public.orcamentos AS orcamento ON orcamento.id = item.orcamento_id
        JOIN public.cotacoes AS cotacao ON cotacao.id = orcamento.cotacao_id
        WHERE p_atendimento IS NULL OR cotacao.atendimento_id = p_atendimento
    )
    SELECT evidencia.atendimento_id,
        COALESCE(pg_catalog.max(evidencia.aprovacao_em), pg_catalog.min(evidencia.ordem_em))
    FROM evidencias AS evidencia
    GROUP BY evidencia.atendimento_id;
$aprovacoes$;

REVOKE ALL PRIVILEGES ON FUNCTION pavollos_admin.aprovacoes_historico(uuid)
    FROM PUBLIC, anon, authenticated;

CREATE FUNCTION pavollos_admin.mvp_historico(p_acao text, p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $historico$
DECLARE
    v_ator uuid;
    v_papel public.papel_usuario;
    v_campos text[];
    v_categoria text;
    v_limite integer;
    v_deslocamento integer;
    v_resposta jsonb;
    v_id uuid;
    v_atendimento public.atendimentos%ROWTYPE;
    v_resultado text;
    v_pode_registrar boolean;
BEGIN
    CASE p_acao
        WHEN 'listar_historico' THEN
            v_ator := pavollos_admin.exigir_perfil(ARRAY['proprietario', 'auxiliar', 'tecnico']);
            v_campos := ARRAY['categoria', 'limite', 'deslocamento'];
        WHEN 'obter_resultado_visita' THEN
            v_ator := pavollos_admin.exigir_perfil(ARRAY['proprietario', 'auxiliar']);
            v_campos := ARRAY['id'];
        WHEN 'registrar_resultado_visita' THEN
            v_ator := pavollos_admin.exigir_perfil(ARRAY['proprietario', 'auxiliar']);
            v_campos := ARRAY['id', 'resultado_visita'];
        ELSE
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Operação de histórico inválida.';
    END CASE;

    IF pg_catalog.jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Informe os dados da operação.';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_object_keys(p_dados) AS campo(chave)
        WHERE NOT (campo.chave = ANY(v_campos))
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Há campos não permitidos na operação.';
    END IF;

    SELECT usuario.papel INTO STRICT v_papel FROM public.usuarios AS usuario WHERE usuario.id = v_ator;

    IF p_acao = 'listar_historico' THEN
        v_categoria := p_dados ->> 'categoria';
        IF v_categoria IS NULL OR v_categoria NOT IN ('servico_aprovado', 'somente_visita', 'visita_cancelada') THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Informe uma categoria válida de histórico.';
        END IF;

        IF (p_dados ? 'limite' AND (
            pg_catalog.jsonb_typeof(p_dados -> 'limite') IS DISTINCT FROM 'number'
            OR (p_dados ->> 'limite') !~ '^[0-9]{1,3}$'
        )) OR (p_dados ? 'deslocamento' AND (
            pg_catalog.jsonb_typeof(p_dados -> 'deslocamento') IS DISTINCT FROM 'number'
            OR (p_dados ->> 'deslocamento') !~ '^[0-9]{1,5}$'
        )) THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Paginação inválida.';
        END IF;
        v_limite := COALESCE((p_dados ->> 'limite')::integer, 30);
        v_deslocamento := COALESCE((p_dados ->> 'deslocamento')::integer, 0);
        IF v_limite NOT BETWEEN 1 AND 100 OR v_deslocamento NOT BETWEEN 0 AND 10000 THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Paginação inválida.';
        END IF;

        IF v_papel = 'tecnico' THEN
            IF v_categoria <> 'servico_aprovado' THEN
                RETURN '[]'::jsonb;
            END IF;
            SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(registro)
                ORDER BY registro.ocorrido_em DESC, registro.id), '[]'::jsonb)
            INTO v_resposta
            FROM (
                SELECT ordem.id, item.escopo AS descricao, cliente.nome AS cliente_nome,
                    ordem.criado_em AS ocorrido_em, 'ordem'::text AS tipo
                FROM public.ordens_servico AS ordem
                JOIN public.itens_orcamento AS item ON item.id = ordem.item_orcamento_id
                JOIN public.orcamentos AS orcamento ON orcamento.id = item.orcamento_id
                JOIN public.cotacoes AS cotacao ON cotacao.id = orcamento.cotacao_id
                JOIN public.atendimentos AS atendimento ON atendimento.id = cotacao.atendimento_id
                JOIN public.clientes AS cliente ON cliente.id = atendimento.cliente_id
                WHERE ordem.tecnico_id = v_ator
                ORDER BY ordem.criado_em DESC, ordem.id
                LIMIT v_limite OFFSET v_deslocamento
            ) AS registro;
        ELSIF v_categoria = 'servico_aprovado' THEN
            SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(registro)
                ORDER BY registro.ocorrido_em DESC, registro.id), '[]'::jsonb)
            INTO v_resposta
            FROM (
                SELECT atendimento.id, atendimento.descricao, cliente.nome AS cliente_nome,
                    aprovacao.ocorrido_em, 'atendimento'::text AS tipo
                FROM pavollos_admin.aprovacoes_historico(NULL) AS aprovacao
                JOIN public.atendimentos AS atendimento ON atendimento.id = aprovacao.atendimento_id
                JOIN public.clientes AS cliente ON cliente.id = atendimento.cliente_id
                ORDER BY aprovacao.ocorrido_em DESC, atendimento.id
                LIMIT v_limite OFFSET v_deslocamento
            ) AS registro;
        ELSE
            SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(registro)
                ORDER BY registro.ocorrido_em DESC, registro.id), '[]'::jsonb)
            INTO v_resposta
            FROM (
                SELECT atendimento.id, atendimento.descricao, cliente.nome AS cliente_nome,
                    COALESCE(atendimento.cancelado_em, atendimento.atualizado_em) AS ocorrido_em,
                    'atendimento'::text AS tipo
                FROM public.atendimentos AS atendimento
                JOIN public.clientes AS cliente ON cliente.id = atendimento.cliente_id
                WHERE atendimento.resultado_visita = v_categoria
                  AND NOT EXISTS (SELECT 1 FROM pavollos_admin.aprovacoes_historico(atendimento.id))
                ORDER BY ocorrido_em DESC, atendimento.id
                LIMIT v_limite OFFSET v_deslocamento
            ) AS registro;
        END IF;
        RETURN v_resposta;
    END IF;

    IF pg_catalog.jsonb_typeof(p_dados -> 'id') IS DISTINCT FROM 'string'
      OR (p_dados ->> 'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'O identificador deve ser um UUID.';
    END IF;
    v_id := (p_dados ->> 'id')::uuid;

    IF p_acao = 'registrar_resultado_visita' THEN
        IF NOT (p_dados ? 'resultado_visita') OR pg_catalog.jsonb_typeof(p_dados -> 'resultado_visita') NOT IN ('string', 'null') THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Informe um resultado de visita válido.';
        END IF;
        v_resultado := p_dados ->> 'resultado_visita';
        IF v_resultado IS NOT NULL AND v_resultado NOT IN ('somente_visita', 'visita_cancelada') THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Informe um resultado de visita válido.';
        END IF;
        IF v_resultado = 'visita_cancelada' AND v_papel <> 'proprietario' THEN
            RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Apenas o proprietário pode registrar uma visita cancelada.';
        END IF;
        -- As operações de orçamento, ordem e encerramento já bloqueiam o mesmo atendimento.
        SELECT atendimento.* INTO v_atendimento FROM public.atendimentos AS atendimento
        WHERE atendimento.id = v_id FOR UPDATE;
    ELSE
        SELECT atendimento.* INTO v_atendimento FROM public.atendimentos AS atendimento
        WHERE atendimento.id = v_id;
    END IF;
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Atendimento não encontrado.';
    END IF;

    v_pode_registrar := (
        v_atendimento.status = 'encerrado'
        OR (v_atendimento.status = 'cancelado' AND v_papel = 'proprietario')
    ) AND NOT EXISTS (SELECT 1 FROM pavollos_admin.aprovacoes_historico(v_id));

    IF p_acao = 'registrar_resultado_visita' THEN
        IF v_atendimento.status = 'cancelado' AND v_papel <> 'proprietario' THEN
            RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Apenas o proprietário pode editar uma visita cancelada.';
        END IF;
        IF NOT v_pode_registrar
          OR (v_resultado = 'somente_visita' AND v_atendimento.status <> 'encerrado')
          OR (v_resultado = 'visita_cancelada' AND v_atendimento.status <> 'cancelado') THEN
            RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'Este atendimento não admite o resultado de visita informado.';
        END IF;
        UPDATE public.atendimentos AS atendimento SET resultado_visita = v_resultado
        WHERE atendimento.id = v_id AND atendimento.resultado_visita IS DISTINCT FROM v_resultado;
        v_atendimento.resultado_visita := v_resultado;
    END IF;

    RETURN pg_catalog.jsonb_build_object(
        'resultado_visita', v_atendimento.resultado_visita,
        'pode_registrar', v_pode_registrar
    );
END;
$historico$;

CREATE FUNCTION public.mvp_historico(p_acao text, p_dados jsonb)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $rpc$
    SELECT pavollos_admin.mvp_historico(p_acao, p_dados);
$rpc$;

REVOKE ALL PRIVILEGES ON FUNCTION pavollos_admin.mvp_historico(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON FUNCTION public.mvp_historico(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pavollos_admin.mvp_historico(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mvp_historico(text, jsonb) TO authenticated;

COMMIT;
