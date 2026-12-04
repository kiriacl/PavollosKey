# Pávolloskeys — Front-end

A interface usa React, TypeScript e Vite. A landing page conta a jornada de um atendimento e abre o painel em `/#/painel`. O painel integrado usa a API Next.js e oferece um modo de demonstração com dados fictícios.

## Executar localmente

Use Node.js 24 e rode os comandos a partir da raiz, no PowerShell. Antes de instalar ou reinstalar, encerre os servidores do projeto com **Ctrl+C** nos respectivos terminais. Confirme que os três comandos de instalação terminaram com sucesso antes de iniciar os servidores.

```powershell
npm.cmd ci
npm.cmd --prefix frontend ci
npm.cmd --prefix backend ci
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
if (!(Test-Path backend/.env.local)) { Copy-Item backend/.env.example backend/.env.local }
```

Em `backend/.env.local`, configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `PAVOLLOS_APP_ORIGIN=http://localhost:5173`. O nome do estabelecimento é opcional e vem de `PAVOLLOS_ESTABELECIMENTO`. Preencha os arquivos locais apenas se ainda estiverem vazios ou precisarem de ajustes.

**Terminal 1 — back-end**, na raiz. Mantenha o processo aberto e aguarde o Next.js ficar pronto.

```powershell
npm.cmd --prefix backend run dev -- --hostname 127.0.0.1 --port 3001
```

**Terminal 2 — front-end**, também na raiz.

```powershell
npm.cmd --prefix frontend run dev
```

Abra `http://localhost:5173`. Com `VITE_API_BASE_URL=/api`, `http://localhost:5173/api/health` verifica o encaminhamento do Vite até o Next.js, mesmo com o Supabase ainda por configurar. Para entrar, use uma conta de teste confirmada no Supabase Auth com perfil ativo. O navegador envia os cookies da sessão para `/api`. Variáveis `VITE_*` são públicas e a única usada aqui é `VITE_API_BASE_URL`.

Se o `npm ci` falhar com `EPERM` ao remover `next-swc*.node` no Windows, pare o Next.js e repita `npm.cmd --prefix backend ci`. Se o arquivo bloqueado for `rolldown*.node`, pare o Vite e repita `npm.cmd --prefix frontend ci`. Uma instalação interrompida do back-end pode deixar o pacote `next` incompleto e causar o erro `Could not find the Next.js package` na inicialização.

Para abrir a demonstração em memória sem editar o `.env.local`, use um terminal do PowerShell separado e abra `http://localhost:5174` depois que o Vite iniciar.

```powershell
$env:VITE_API_BASE_URL = ' '
npm.cmd --prefix frontend run dev -- --port 5174
```

A demonstração permite explorar a interface, os gráficos e os formulários de Clientes e Solicitações. Recarregar a página restaura os dados da amostra.

Em produção, sirva `frontend/dist` com HTTPS e encaminhe `/api/*` ao Next.js no mesmo domínio. Preserve o caminho, o cabeçalho `Origin` e os cookies. Use a origem HTTPS do site em `PAVOLLOS_APP_ORIGIN`. `vite preview` serve o build local para checagem visual.

| Comando na raiz | Resultado |
| --- | --- |
| `npm.cmd --prefix frontend run lint` | Executa a análise ESLint. |
| `npm.cmd --prefix frontend run build` | Verifica TypeScript e gera `frontend/dist`. |
| `npm.cmd --prefix frontend run preview` | Serve o último build para inspeção. |

## Telas conectadas à API

| Tela | Comportamento |
| --- | --- |
| Acesso | Login, recuperação do perfil ao recarregar, expiração de sessão e logout. |
| Central de operações | Fila de atendimentos em aberto, ações rápidas, ordens que aguardam andamento, amostra de orçamentos enviados e gráficos de solicitações. Técnico acompanha as próprias ordens. |
| Clientes | Lista, pesquisa, cadastro, consulta, edição e lista de atendimentos por cliente. A API grava nome, telefone e e-mail. |
| Solicitações | Lista, filtros, cadastro e consulta de atendimentos, histórico e encerramento ou cancelamento conforme o perfil. A criação registra cliente, canal e descrição. |
| Orçamentos | Cotação inicial ou complementar, versões, itens, total do banco, envio, aprovação, recusa, expiração e geração de ordem por item aprovado. O envio registra a mudança de estado. |
| Serviços | Consulta de ordens e histórico. Proprietário atribui, reatribui e cancela. Técnico atribuído inicia, anota e conclui. |
| Histórico | Eventos por atendimento e por ordem, conforme o perfil. |
| Configurações | Estabelecimento e perfil da sessão. Proprietário vincula usuários Auth já convidados e confirmados. |
| Visitas e estoque | Telas de escopo com a indicação de que os recursos aguardam API. |

A camada `src/services/` adapta o JSON da API ao formato da interface. Os campos adicionais de Clientes e Solicitações e a edição livre de solicitações pertencem ao modo de demonstração. No modo API, a data de solicitação vem do instante de criação, exibido no fuso de São Paulo. As listas buscam páginas de até 100 registros para manter pesquisa, filtros e indicadores locais. O Dashboard considera os registros visíveis ao perfil autenticado.

A autorização é aplicada pelo servidor e pelas funções PostgreSQL. As telas usam o perfil para apresentar as ações disponíveis. Consulte os métodos, campos e códigos HTTP no [contrato da API](../backend/INTEGRACAO.md) e as decisões e limitações no [relatório de integração](../RELATORIO-INTEGRACAO.md).

## Interface e histórico de desenvolvimento

**Navegação.** `src/App.tsx` lê o fragmento do endereço e usa a tabela em `src/routes/routes.ts` para escolher a tela. Links como `/#/painel/clientes` funcionam ao recarregar a página e com os controles de histórico do navegador. O menu, os atalhos e a página de cada módulo usam a mesma definição de título, ícone e escopo. No modo API, o painel verifica a sessão antes de carregar os módulos.

**Interface.** A landing page tem navegação por capítulo, uma jornada acessível por controles manuais e uma prévia do produto com abas. O painel reutiliza a barra de navegação em um menu modal nas telas menores. Há link para pular ao conteúdo, indicação da página atual, foco no título ao navegar e fechamento do menu com Escape.

**Movimento.** A página revela as demandas e as reúne em uma fila com animações CSS vinculadas à rolagem quando o navegador oferece suporte. Em telas amplas e altas, o painel de jornada acompanha a etapa sob o centro da janela. A rolagem continua nativa e os botões também permitem escolher uma etapa. Em telas estreitas ou baixas, a jornada usa navegação compacta. Com movimento reduzido, os mesmos registros são apresentados estaticamente.

**Dados.** A visão geral usa `useDashboard` para os dados administrativos e `usePanelContext` para os atalhos. O módulo de Clientes usa `useClients` para a lista, a pesquisa e a paginação. As consultas reutilizam o carregamento, o cancelamento e a nova tentativa de `useAsyncData`. Os serviços escolhem a amostra ou a API REST conforme a configuração de ambiente. O estabelecimento “Chaveiro Horizonte” e os registros da amostra são fictícios.

### Redesign conceitual da landing

**Auditoria.** Na captura da versão anterior, a chave predominava na primeira dobra e a prévia do produto só aparecia depois dos blocos de funcionalidades. A grade deixava pouco contexto sobre como as demandas se relacionavam. A versão atual traz a interface para o hero e reapresenta os mesmos quatro chamados dispersos como registros organizados na fila da oficina.

**Direção editorial.** Papel claro, grafite esverdeado e um acento de alta visibilidade distinguem a landing. A tipografia Space Grotesk e Inter e o tema existente foram reutilizados. O símbolo PK foi redesenhado em vetor e passou a compartilhar o mesmo recurso de marca com o favicon. A composição alterna um quadro de atividade, uma fila alinhada, uma ficha que acompanha a rolagem e capturas das telas reais. Referências de apresentação de produto e progressão visual. [Linear](https://linear.app/) · [Stripe](https://stripe.com/) · [Apple](https://www.apple.com/macbook-air/) · [Framer](https://www.framer.com/)

**Jornada e dados.** A abertura residencial de Mariana passa por oito etapas. Mensagens e ligações são ilustrativas, e o registro é feito pela equipe. Os indicadores e gráficos da prévia são calculados sobre as amostras existentes. As abas de orçamento, ordem e histórico exibem registros fictícios e identificam a necessidade da API para operá-los. Visitas e Estoque aparecem como planejados. As seis abas têm seleção por teclado, com setas, Home e End. [Padrão de abas do W3C](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)

| Área | Arquivos principais |
| --- | --- |
| Roteiro e navegação pública | `src/pages/Landing/LandingPage.tsx`, `src/pages/Landing/story.ts`, `src/pages/Landing/landing.css` e `src/routes/routes.ts`. |
| Jornada e prévia | `src/pages/Landing/ServiceJourney.tsx` e `src/pages/Landing/PanelPreview.tsx`. |
| Marca e capturas | `src/assets/pk-mark.svg`, `src/components/ui/Brand.tsx`, `src/components/ui/Icon.tsx`, `index.html` e `public/demo-{desktop,mobile}.webp`. |
| Limpeza do 3D | Manifesto e lockfile da raiz, `vite.config.ts`, componentes da cena, tipagem JSX, detecção de WebGL e poster. A versão com a chave está preservada no commit `5724f47`. |

**Verificação.** Build, lint, os 11 testes de validação e PostgreSQL e a suíte HTTP passaram. No Edge, a landing foi verificada em 360, 390, 768, 1024, 1440 e 1920 px. A checagem cobriu rolagem nativa, avanço manual e automático na jornada, teclado, menu móvel, temas, movimento reduzido, imagens e links para o painel. O pacote 3D opcional, de cerca de 266 kB com gzip na versão anterior, saiu do build.

### Central de operações — fase 2

**Diagnóstico.** Na auditoria das nove telas no Edge, o painel anterior cabia em 390 px e usava uma navegação linear. Cinco cartões com peso parecido competiam por atenção. O proprietário precisava sair da visão geral para abrir os formulários, e o técnico via contagens sem uma fila que levasse à ordem. A paleta azul separava visualmente o painel da landing.

**Decisões e entregas.** Os dois ambientes compartilham os tokens off-white, floresta e verde-limão. O limão marca a ação principal, a seleção e o primeiro indicador do resumo. Conferir pendências, agir e avaliar o desempenho são seções sucessivas. A barra lateral recolhe, os módulos têm agrupamento e a barra inferior aproxima as rotas frequentes no celular. O cabeçalho identifica o estabelecimento, oferece o tema e agrupa as opções da sessão em um menu de perfil. Ctrl ou Cmd + K abre a busca de páginas e ações. A busca aceita texto sem acentos, setas, Enter e Escape.

**Fluxos e dados.** Os atalhos de cadastro abrem os formulários existentes. As linhas de atendimento, orçamento e ordem levam ao respectivo registro. O quadro de orçamentos mostra até quatro versões enviadas, consultando até duas cotações por atendimento entre os cinco atendimentos abertos mais recentes. A página de orçamentos continua disponível para consultar outros registros. O técnico vê as ordens retornadas para a própria sessão e usa os controles de execução já existentes. Na demonstração, a abertura residencial de Mariana aparece na fila de atendimentos. O detalhe de ordens e orçamentos é identificado como dependente da API. A landing traz no hero um recorte da fila e mantém os gráficos e as seis abas na seção do produto. As capturas WebP atualizadas somam cerca de 128 kB, com carregamento sob demanda.

| Área | Arquivos |
| --- | --- |
| Central e dados | `src/pages/Painel/{OperationsOverview.tsx,workbench.css,PanelPages.tsx,dashboard.css}`, `src/hooks/useDashboard.ts`, `src/services/dashboard.ts` e `src/types/dashboard.ts`. Os componentes duplicados de cartões e indicadores deram lugar ao resumo e à fila. |
| Navegação e sessão | `src/components/layout/{PanelLayout.tsx,panel-layout.css,CommandPalette.tsx}`, `src/routes/{panelNavigation.ts,routes.ts}` e `src/App.tsx`. |
| Atalhos para fluxos existentes | `src/pages/Clientes/ClientsPage.tsx`, `src/pages/Solicitacoes/RequestsPage.tsx` e `src/pages/Painel/{BudgetsPage,OrdersPage}.tsx`. |
| Tema e apresentação | `src/{design-system.css,index.css,App.css,theme.ts}`, `index.html`, `src/pages/Landing/{PanelPreview.tsx,landing.css}` e `public/demo-{desktop,mobile}.webp`. |

**Verificação.** Build e lint dos dois projetos, os 11 testes de validação e PostgreSQL e a suíte HTTP passaram. No Edge, o painel foi exercitado de 360 a 1920 px, com os oito módulos verificados a 390 px. Foram conferidos os dois temas, o cadastro pela busca, os atalhos, a continuidade de Mariana e as oito etapas da landing. O axe não apontou violações nas seis vistas avaliadas. Com a API local de teste, foram verificados carregamento, erro, nova tentativa e ausência de dados. O proprietário criou cliente e solicitação e abriu orçamento e ordem pelos links da Central. O técnico iniciou a ordem no celular, teve a permissão comercial recusada pela API e voltou ao painel com o estado atualizado.

**Pendências.** A homologação no Supabase remoto depende da configuração do ambiente. O redesenho aprofundado de cada módulo fica para as etapas próprias.

### Etapas anteriores

- Etapas 1 e 2. Landing page, cena 3D e navegação dos módulos. Os testes anteriores no Chrome cobriram navegação por teclado, menu móvel, pausa, movimento reduzido e perda de WebGL.
- Etapa 3. Dashboard com gráficos, lista e paginação. Os testes da demonstração cobriram busca, filtros e estados de carregamento, erro e lista vazia.
- Etapa 4. Cadastro e consulta de clientes, edição em diálogo e validação de campos. Na demonstração, endereço, WhatsApp e observações fazem parte do formulário.
- Etapa 5. Cadastro, consulta e edição de solicitações de demonstração, com origens e status da amostra, página de seis registros e links diretos no Dashboard. A correção da landing page permitiu a quebra do título em larguras menores.
