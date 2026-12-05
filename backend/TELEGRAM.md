# Triagens do Telegram

O n8n envia `POST /api/v1/integracoes/telegram/entrada` com o envelope V0.3 e `X-Idempotency-Key`. A rota exige `Authorization: Bearer …`. Um reenvio com a mesma chave e o mesmo conteúdo devolve o mesmo `triagem_id`. A reutilização da chave com conteúdo diferente devolve HTTP 409.

O banco guarda categoria, tipo, horário, presença de foto e pendência de revisão. A chave do evento e a impressão do envelope são guardadas como hashes. O texto da mensagem, o ID do chat e o arquivo da foto ficam fora da tabela. A triagem é uma entrada para revisão, e solicitações formais, clientes, orçamentos e ordens de serviço seguem as rotas comerciais do sistema.

Com a aba de Solicitações visível, o painel de proprietário ou auxiliar ativo consulta `GET /api/triagens/telegram` a cada cinco segundos após a última leitura. A rota mostra até 50 registros recentes. As requisições são canceladas ao sair da tela.

Antes de habilitar o nó de requisição no n8n, aplique [telegram_triagem.sql](../supabase/deploy/telegram_triagem.sql) no projeto autorizado com o cadastro de perfis existente. Implante o backend e o frontend na mesma origem HTTPS ou atrás do proxy do painel. Configure `PAVOLLOS_N8N_TOKEN` nas variáveis do backend e como Header Auth do n8n. Configure `PAVOLLOS_SUPABASE_SERVER_KEY` exclusivamente no backend. Valide a entrega de um evento de teste, o recibo, a ausência de duplicata e a exibição no painel autenticado antes de encaminhar triagens de clientes.
