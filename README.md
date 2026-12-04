# PávollosKeys

Interface React 19, TypeScript, Vite, Tailwind e Three.js; API Next.js 16 com Supabase Auth e PostgreSQL. Use Node.js 24 ou 26 e npm. Os serviços mantêm instalações e lockfiles independentes.

## Executar no Windows / PowerShell

Na raiz do repositório, em uma máquina nova:

```powershell
npm.cmd run setup
```

Abra **[.env.local](./.env.local) na raiz**, criado automaticamente e ignorado pelo Git, e preencha somente:

```dotenv
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
```

Use a URL base do projeto e a chave pública `sb_publishable_...` do Dashboard. Nunca use `service_role`, `sb_secret_...` ou senha do banco. O setup preserva valores existentes e aproveita os nomes antigos `NEXT_PUBLIC_SUPABASE_*` quando os novos ainda não existem. Depois disso, edite os nomes `SUPABASE_*`. Variáveis exportadas no processo têm precedência.

```powershell
npm.cmd run dev
```

Abra **http://localhost:5173** ou **http://localhost:5173/#/painel**. A API fica em http://localhost:3001. O Vite encaminha `/api` ao servidor, preservando cookies. `Ctrl+C` encerra os serviços. Portas ocupadas produzem um erro claro; encerre a instância anterior. `npm.cmd` evita o bloqueio de `npm.ps1` sem alterar a política de segurança do PowerShell.

## Ambiente central

O modelo completo é [.env.example](./.env.example). Next.js carrega o ambiente central pela configuração e Vite usa a raiz como diretório de ambiente, expondo apenas variáveis `VITE_` ao navegador. As credenciais não precisam ser duplicadas.

| Variável | Uso / padrão local |
| --- | --- |
| `SUPABASE_URL` | URL base do projeto. |
| `SUPABASE_PUBLISHABLE_KEY` | Chave pública `sb_publishable_`. |
| `PAVOLLOS_APP_ORIGIN` | `http://localhost:5173`; origem exata do navegador para permitir mutações. |
| `PAVOLLOS_ESTABELECIMENTO` | Nome exibido no painel, padrão PávollosKeys. |
| `VITE_API_BASE_URL` | `/api` usa a API real; vazio ativa a demonstração existente. |

Reinicie após editar. Arquivos locais legados são preservados; evite valores divergentes em `backend/.env`, `backend/.env.local` ou `frontend/.env.local`. A raiz é a configuração recomendada. Em produção, injete as variáveis no processo, configure origem HTTPS e encaminhe `/api` no proxy público; o proxy Vite só existe em desenvolvimento.

## Verificar Supabase

```powershell
npm.cmd run check:supabase
```

Esse comando consulta Auth e Data API, sem imprimir credenciais ou modificar dados. RPCs podem ficar invisíveis anonimamente devido aos grants restritos; a chave pública não permite auditar todo o esquema.

`GET http://localhost:5173/api/health` retorna `{"status":"ok"}` e verifica API/proxy sem consultar Supabase. Para validar a sessão real, abra o painel e entre com uma conta Auth existente com perfil ativo. O formulário aparece quando a consulta falha; a visão geral autenticada mostra o estabelecimento e os atalhos da API.

**Pré-requisitos externos:** URL e chave não criam esquema nem usuários. O DDL original da migration 001 não está neste checkout; a fixture histórica é exclusiva de testes. Um administrador precisa conferir o esquema remoto, migrations 002–005 e o primeiro proprietário conforme [guia Supabase](supabase/README.md) e [implantação](supabase/deploy/README.md). Não aplique a fixture em produção nem o pacote SQL sem conferir o estado remoto. Os comandos desta configuração não aplicam migrations remotas.

As páginas dos módulos ainda exibem o escopo planejado, sem telas CRUD completas. A API de negócio está documentada no [contrato](backend/INTEGRACAO.md). WhatsApp/n8n é uma integração prevista: não há workflow, webhook ou credenciais implementados neste checkout.

## Validações

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:http
```

Execute o build antes de `test:http`. Testes de validação, migrations, RLS e HTTP usam PostgreSQL em memória (PGlite) e Auth/transporte simulados, sem credenciais reais. A suíte pgTAP exige Supabase local descartável e esquema conferido. O build gera `backend/.next` e `frontend/dist`. Para produção, sirva a interface compilada e execute `npm.cmd --prefix backend start -- --port 3001` atrás de um proxy HTTPS.

## Próximos commits

```powershell
git status
git add .
git diff --cached --stat
git diff --cached --check
git commit -m "Descreve a alteração realizada"
```

Ambientes, dependências, caches e builds são ignorados. Confira o staging. Se faltar identidade, configure `git config user.name "Seu nome"` e `git config user.email "seu@email.com"` neste repositório. Commits locais não precisam de autenticação GitHub; o envio é separado e não há push automático.
