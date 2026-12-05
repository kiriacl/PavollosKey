BEGIN;
SET LOCAL search_path = '';

CREATE TABLE pavollos_admin.visitas (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    atendimento_id uuid NOT NULL REFERENCES public.atendimentos(id),
    agendada_para timestamptz NOT NULL CHECK (pg_catalog.isfinite(agendada_para)),
    endereco text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(endereco)) BETWEEN 1 AND 500),
    taxa numeric(12,2) NOT NULL DEFAULT 0 CHECK (taxa >= 0),
    status text NOT NULL DEFAULT 'agendada' CHECK (status IN ('agendada', 'realizada', 'cancelada')),
    criado_por uuid NOT NULL REFERENCES public.usuarios(id),
    atualizado_por uuid NOT NULL REFERENCES public.usuarios(id),
    atualizado_em timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX visitas_atendimento_idx ON pavollos_admin.visitas (atendimento_id);
CREATE INDEX visitas_agenda_idx ON pavollos_admin.visitas (agendada_para, id);

CREATE TABLE pavollos_admin.materiais (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    codigo text NOT NULL UNIQUE CHECK (pg_catalog.char_length(codigo) BETWEEN 1 AND 40),
    nome text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(nome)) BETWEEN 1 AND 120),
    unidade text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(unidade)) BETWEEN 1 AND 30),
    quantidade integer NOT NULL DEFAULT 0 CHECK (quantidade BETWEEN 0 AND 1000000000),
    minimo integer NOT NULL DEFAULT 0 CHECK (minimo BETWEEN 0 AND 1000000000),
    criado_por uuid NOT NULL REFERENCES public.usuarios(id)
);

CREATE TABLE pavollos_admin.movimentos_estoque (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    material_id uuid NOT NULL REFERENCES pavollos_admin.materiais(id),
    tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    quantidade integer NOT NULL CHECK (quantidade BETWEEN 1 AND 1000000000),
    saldo integer NOT NULL CHECK (saldo BETWEEN 0 AND 1000000000),
    motivo text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(motivo)) BETWEEN 1 AND 500),
    ator_id uuid NOT NULL REFERENCES public.usuarios(id),
    criado_em timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

CREATE INDEX movimentos_estoque_material_idx
    ON pavollos_admin.movimentos_estoque (material_id, criado_em DESC, id DESC);

ALTER TABLE pavollos_admin.visitas ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavollos_admin.materiais ENABLE ROW LEVEL SECURITY;
ALTER TABLE pavollos_admin.movimentos_estoque ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pavollos_admin.visitas, pavollos_admin.materiais, pavollos_admin.movimentos_estoque
    FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.mvp_oficina(p_acao text, p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $oficina$
DECLARE
    v_ator uuid := pavollos_admin.exigir_perfil(ARRAY['proprietario', 'auxiliar']);
    v_result jsonb;
    v_id uuid;
    v_tipo text;
    v_quantidade integer;
    v_saldo integer;
    v_limite integer := COALESCE((p_dados->>'limite')::integer, 50);
    v_offset integer := COALESCE((p_dados->>'deslocamento')::integer, 0);
BEGIN
    IF v_limite NOT BETWEEN 1 AND 100 OR v_offset NOT BETWEEN 0 AND 10000 THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Paginação inválida.';
    END IF;

    CASE p_acao
    WHEN 'listar_visitas' THEN
        SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(q) ORDER BY q.agendada_para, q.id), '[]'::jsonb)
          INTO v_result
          FROM (
              SELECT v.id, v.atendimento_id, v.agendada_para, v.endereco, v.taxa, v.status, c.nome AS cliente
                FROM pavollos_admin.visitas v
                JOIN public.atendimentos a ON a.id = v.atendimento_id
                JOIN public.clientes c ON c.id = a.cliente_id
               ORDER BY v.agendada_para, v.id LIMIT v_limite OFFSET v_offset
          ) q;
    WHEN 'agendar_visita', 'reagendar_visita' THEN
        IF p_acao = 'agendar_visita' THEN
            v_id := (p_dados->>'atendimento_id')::uuid;
        ELSE
            SELECT atendimento_id INTO v_id FROM pavollos_admin.visitas WHERE id = (p_dados->>'id')::uuid;
        END IF;
        PERFORM 1 FROM public.atendimentos WHERE id = v_id AND status = 'aberto' FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'Selecione um atendimento aberto.';
        END IF;
        IF p_acao = 'agendar_visita' THEN
            INSERT INTO pavollos_admin.visitas
                (atendimento_id, agendada_para, endereco, taxa, criado_por, atualizado_por)
            VALUES (v_id, (p_dados->>'agendada_para')::timestamptz, pg_catalog.btrim(p_dados->>'endereco'),
                    COALESCE((p_dados->>'taxa')::numeric, 0), v_ator, v_ator)
            RETURNING id INTO v_id;
        ELSE
            UPDATE pavollos_admin.visitas
               SET agendada_para = (p_dados->>'agendada_para')::timestamptz,
                   endereco = pg_catalog.btrim(p_dados->>'endereco'), taxa = (p_dados->>'taxa')::numeric,
                   atualizado_por = v_ator, atualizado_em = pg_catalog.now()
             WHERE id = (p_dados->>'id')::uuid AND status = 'agendada'
            RETURNING id INTO v_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'A visita não está agendada.';
            END IF;
        END IF;
        v_result := pg_catalog.jsonb_build_object('id', v_id);
    WHEN 'alterar_visita' THEN
        v_tipo := p_dados->>'status';
        IF v_tipo IS NULL OR v_tipo NOT IN ('realizada', 'cancelada') THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Situação inválida.';
        END IF;
        UPDATE pavollos_admin.visitas SET status = v_tipo, atualizado_por = v_ator, atualizado_em = pg_catalog.now()
          WHERE id = (p_dados->>'id')::uuid AND status = 'agendada' RETURNING id INTO v_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'A visita não está agendada.';
        END IF;
        v_result := pg_catalog.jsonb_build_object('id', v_id);
    WHEN 'listar_materiais' THEN
        SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(q) ORDER BY q.nome, q.id), '[]'::jsonb)
          INTO v_result FROM (
            SELECT id, codigo, nome, unidade, quantidade, minimo FROM pavollos_admin.materiais
             ORDER BY nome, id LIMIT v_limite OFFSET v_offset
          ) q;
    WHEN 'cadastrar_material' THEN
        INSERT INTO pavollos_admin.materiais (codigo, nome, unidade, minimo, criado_por)
        VALUES (pg_catalog.upper(pg_catalog.btrim(p_dados->>'codigo')), pg_catalog.btrim(p_dados->>'nome'),
                pg_catalog.btrim(p_dados->>'unidade'), COALESCE((p_dados->>'minimo')::integer, 0), v_ator)
        RETURNING id INTO v_id;
        v_result := pg_catalog.jsonb_build_object('id', v_id);
    WHEN 'listar_movimentos' THEN
        SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(q) ORDER BY q.criado_em DESC, q.id DESC), '[]'::jsonb)
          INTO v_result FROM (
            SELECT id, tipo, quantidade, saldo, motivo, criado_em FROM pavollos_admin.movimentos_estoque
             WHERE material_id = (p_dados->>'id')::uuid
             ORDER BY criado_em DESC, id DESC LIMIT v_limite OFFSET v_offset
          ) q;
    WHEN 'movimentar_material' THEN
        v_id := (p_dados->>'id')::uuid;
        v_tipo := p_dados->>'tipo';
        v_quantidade := (p_dados->>'quantidade')::integer;
        IF v_tipo IS NULL OR v_tipo NOT IN ('entrada', 'saida') OR v_quantidade IS NULL
           OR v_quantidade NOT BETWEEN 1 AND 1000000000 THEN
            RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Movimentação inválida.';
        END IF;
        UPDATE pavollos_admin.materiais
           SET quantidade = quantidade + CASE WHEN v_tipo = 'entrada' THEN v_quantidade ELSE -v_quantidade END
         WHERE id = v_id AND quantidade + CASE WHEN v_tipo = 'entrada' THEN v_quantidade ELSE -v_quantidade END
                             BETWEEN 0 AND 1000000000
        RETURNING quantidade INTO v_saldo;
        IF NOT FOUND THEN
            IF NOT EXISTS (SELECT 1 FROM pavollos_admin.materiais WHERE id = v_id) THEN
                RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Material não encontrado.';
            END IF;
            RAISE EXCEPTION USING ERRCODE = '55000', MESSAGE = 'A movimentação deixaria o saldo fora dos limites.';
        END IF;
        INSERT INTO pavollos_admin.movimentos_estoque (material_id, tipo, quantidade, saldo, motivo, ator_id)
        VALUES (v_id, v_tipo, v_quantidade, v_saldo, pg_catalog.btrim(p_dados->>'motivo'), v_ator)
        RETURNING id INTO v_id;
        v_result := pg_catalog.jsonb_build_object('id', v_id, 'saldo', v_saldo);
    ELSE
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Operação de oficina inválida.';
    END CASE;
    RETURN v_result;
END;
$oficina$;

REVOKE ALL ON FUNCTION public.mvp_oficina(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mvp_oficina(text, jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
