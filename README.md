# ebooksaas — Fase 1 (Fundação)

SaaS de criação de e-books com IA. Este README documenta o que foi
entregue na **Fase 1**, como rodar o projeto, e o que fica pendente para
as próximas fases — sem nada escondido.

## Rodando localmente

```bash
npm install

# 1. Suba um PostgreSQL (local ou em container) e ajuste .env
cp .env.example .env
# edite DATABASE_URL, SESSION_SECRET, APP_URL no .env

# 2. Aplique o schema no banco
psql "$DATABASE_URL" -f prisma/migrations/0001_init/migration.sql

# 3. Popule nichos/subnichos
npm run db:seed

# 4. Rode
npm run dev
```

Depois que o passo 2 acima funcionar, tente também `npx prisma generate`
e `npx prisma migrate dev` — numa máquina/CI sem bloqueio de rede para
`binaries.prisma.sh`, esses comandos devem funcionar normalmente (ver
seção "Sobre o Prisma" abaixo).

## O que está implementado de verdade nesta fase

- **Banco de dados real** (PostgreSQL) com o schema completo de todas as
  fases do produto — não só da Fase 1 (ver `prisma/schema.prisma`).
- **Autenticação completa**: cadastro, login, logout, recuperação de
  senha (com token de uso único e expiração de 1h), troca de senha,
  sessões persistidas no banco (não é JWT stateless — pode ser revogada).
- **Proteção de rotas em duas camadas**: `proxy.ts` (checagem rápida de
  cookie, redireciona antes de renderizar) + `app/(app)/layout.tsx`
  (validação real contra o banco em toda página autenticada).
- **Isolamento de dados por usuário**: toda query de projeto valida
  `project.userId === session.user.id` no servidor — testado
  explicitamente (ver `tests/db-integration.test.ts`, teste de IDOR).
- **Dashboard com métricas reais** (contagem de projetos por status,
  projetos recentes) — nada hardcoded, zero projeto = tela vazia real.
- **"Meus E-books"**: busca, filtro por status, exclusão com confirmação.
- **Wizard de criação** com as 11 etapas mapeadas do fluxo original:
  - Etapas **1 (Nicho)**, **2 (Subnicho)** e **3 (Configuração do
    produto)** são funcionais de ponta a ponta, com dados reais vindos
    do banco (14 nichos, ~47 subnichos no seed) e autosave a cada etapa.
  - Etapas **4–11** (planejamento/geração do e-book por IA, página de
    vendas, copy, vídeo, grupos, resumo) aparecem no stepper mas ficam
    num estado "bloqueado" explícito, informando qual fase do roadmap
    as implementa — nenhuma tela finge estar pronta.
- **Sidebar e layout principal** com as áreas mapeadas: Dashboard, Meus
  E-books, Criar E-book, Integrações, Configurações, Sair.
- **Arquitetura de serviços das próximas fases já desenhada**, isolada e
  claramente marcada como pendente (não fake, não adivinhada):
  - `lib/services/payment-gateway/` — interface `PaymentGatewayService` +
    `ApplyfyPaymentGatewayService`, cujos métodos lançam erro explicando
    exatamente o que falta (ver seção "Sobre a Applyfy" abaixo).
  - `lib/services/ai/`, `lib/services/video/`,
    `lib/services/seller-integration/` — interfaces para IA de texto,
    geração de vídeo e integrações opcionais Kiwify/Cakto.
  - `lib/email/` — `EmailService` com provider de console para dev
    (loga o link de reset em vez de enviar e-mail de verdade) e ponto de
    extensão documentado para um provedor real (Resend, etc.).

## Testado de verdade, não só "deveria funcionar"

- `npm run build` — build de produção limpo, 0 erros, 0 warnings.
- `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — 19 testes passando, incluindo testes de integração
  contra o PostgreSQL real (criação de usuário, isolamento de projeto
  por dono/IDOR, nichos do seed).
- **Smoke test HTTP de ponta a ponta**, rodado manualmente contra o
  build de produção: `POST /register` com dados reais → recebe
  `Set-Cookie: session_token=...; HttpOnly; Secure; SameSite=lax` → esse
  cookie é aceito em `GET /dashboard`, que responde 200 e renderiza o
  nome/e-mail reais do usuário — confirmando que sessão, cookie e
  proteção de rota funcionam de fato, não só no papel.

## Sobre o Prisma (leia antes de estranhar o uso de `pg` direto)

O ambiente onde este projeto foi montado bloqueia o domínio
`binaries.prisma.sh`, que o `prisma generate`/`prisma migrate` usa para
baixar o schema engine nativo. Não deu pra contornar isso (tentei os
pacotes WASM oficiais — `@prisma/schema-engine-wasm` — mas a CLI 7.x
ainda exige o binário nativo em parte do fluxo de `generate`).

Decisão tomada: `prisma/schema.prisma` continua sendo a fonte da
verdade do schema (está completo, para todas as fases). A migration SQL
em `prisma/migrations/0001_init/migration.sql` foi escrita manualmente
para ser **idêntica** ao que o Prisma geraria a partir desse schema, e
já está aplicada e registrada em `_prisma_migrations`. A camada de
acesso a dados desta fase (`lib/db/*.ts`) usa `pg` com SQL parametrizado
em vez do Prisma Client gerado.

Isso é uma restrição do ambiente onde eu trabalhei, não do código. Numa
máquina/CI normal (sem esse bloqueio de rede — o caso comum), basta
rodar:

```bash
npx prisma generate
npx prisma migrate dev
```

e o Prisma Client passa a funcionar normalmente. Trocar `lib/db/*.ts`
para usar o client gerado é um refactor mecânico (as queries já
retornam exatamente os mesmos shapes que os models do Prisma).

## Sobre a Applyfy (Fase 2 — bloqueada, como combinado)

Não implementei a integração Applyfy, como acordado. O que já está
pronto:

- Interface `PaymentGatewayService` (`lib/services/payment-gateway/types.ts`)
  desacoplada de qualquer provedor.
- `ApplyfyPaymentGatewayService` com os 3 métodos do contrato, todos
  lançando `ApplyfyNotConfiguredError` com a lista exata do que falta.
- Confirmei na documentação pública da Applyfy
  (https://ajuda.applyfy.com.br): API pública em JSON, rate limit de
  100 req/min, chave gerada em Integrações → API, webhooks configurados
  por produto no painel (não via API). A documentação técnica completa
  (endpoints, payloads, nomes de eventos) fica em
  `app.applyfy.com.br/docs`, atrás de login — não tenho acesso a ela.

Para destravar a Fase 2, preciso de: conta Applyfy com os planos
MONTHLY/LIFETIME cadastrados como produtos, `APPLYFY_API_KEY`, webhook
configurado apontando para `${APP_URL}/api/webhooks/applyfy` com
`APPLYFY_WEBHOOK_SECRET`, e o conteúdo de `app.applyfy.com.br/docs`.

## Variáveis de ambiente

Ver `.env.example`. Resumo do que cada uma faz e o que está pendente:

| Variável | Status |
|---|---|
| `DATABASE_URL` | Necessária, já funcional |
| `SESSION_SECRET` | Reservada para uso futuro (a sessão hoje é opaca+DB, não JWT) |
| `APP_URL` | Necessária (usada em links de e-mail) |
| `EMAIL_PROVIDER` | `console` funcional (loga no servidor). `resend` etc. pendente |
| `APPLYFY_API_KEY` / `APPLYFY_WEBHOOK_SECRET` | Pendente — Fase 2 |
| `AI_PROVIDER_API_KEY` | Pendente — Fase 4/7/8 |
| `VIDEO_PROVIDER_API_KEY` | Pendente — Fase 8 |

## Estrutura de pastas

```
app/
  (auth)/            login, registro, esqueci/redefinir senha
  (app)/             área autenticada (layout com sidebar + guarda de sessão)
    dashboard/
    projetos/        "Meus E-books" + wizard em [id]/
    integracoes/
    configuracoes/
lib/
  db/                acesso a dados (pg parametrizado) por entidade
  auth/               senha, tokens, sessão
  email/              EmailService + provider de console
  services/
    payment-gateway/  Applyfy (pendente, documentado)
    ai/               interface (pendente)
    video/            interface (pendente)
    seller-integration/  Kiwify/Cakto (pendente)
  validation/         schemas zod
prisma/
  schema.prisma       fonte da verdade do schema (todas as fases)
  migrations/0001_init/migration.sql
  seed.ts
tests/
```

## Próximos passos sugeridos

1. Você revisa esta Fase 1 (rode `npm run dev` localmente, teste o
   cadastro/login/wizard).
2. Quando quiser destravar a Fase 2, me manda o conteúdo de
   `app.applyfy.com.br/docs` (ou acesso à conta).
3. Me diz qual provedor de IA de texto e de vídeo/avatar vocês vão usar,
   para eu não ter que adivinhar na Fase 4/7/8.

---

# Fase 2 — Motor de IA, Wizard 4-11, Applyfy (plumbing), Exportação

## O que foi implementado de verdade

- **Motor de IA** (`lib/services/ai/`): implementação real contra a API da
  Anthropic (`api.anthropic.com`). Decisão de engenharia registrada — o
  provedor não havia sido definido, então escolhi uma API que sei
  implementar corretamente, sem inventar formato de request/response.
  Cobre: geração de estrutura do e-book (outline), geração e regeneração
  de capítulo, copy da página de vendas e roteiro de vídeo. Sem
  `AI_PROVIDER_API_KEY`, todas as chamadas falham com
  `AIProviderNotConfiguredError` (testado).
- **Wizard, etapas 4-11**, todas funcionais e persistindo no banco real:
  4) planejamento (outline via IA, editável antes de aprovar), 5-6)
  geração e revisão/edição de capítulos (geração em lote ou por capítulo,
  edição manual, regeneração, versionamento), 7) página de vendas (cores +
  preview em tempo real + slug único), 8) copy via IA (editável), 9)
  roteiro de vídeo via IA (renderização do vídeo em si continua pendente
  de provedor — nunca fingida), 10) grupos Facebook/WhatsApp (CRUD real,
  base vazia até curadoria administrativa — sem grupo inventado), 11)
  resumo + exportação PDF/EPUB + finalização do projeto.
- **"Pular etapa"**: replica o comportamento do produto original — cada
  etapa pode ser pulada sem preencher dados, avançando o wizard.
- **Applyfy — plumbing real, nunca fake**: página `/assinatura` com os
  dois planos reais (R$170/mês, R$290 vitalício); o botão de assinar
  chama o `PaymentGatewayService` de verdade e, como ele ainda não está
  implementado, mostra o motivo exato do bloqueio — nunca cria uma
  assinatura como se o pagamento tivesse sido aprovado.
  `POST /api/webhooks/applyfy` responde **501** (nunca 200) enquanto a
  verificação de assinatura/payload não puder ser feita de verdade.
  `activateSubscriptionFromPayment` (`lib/billing/`) é a lógica de
  ativação em si — pura, desacoplada da Applyfy, 100% testada — pronta
  para ligar assim que tivermos o contrato oficial.
- **Exportação PDF/EPUB** (`lib/services/export/`): geração real via
  `pdfkit` (PDF) e estrutura EPUB3 montada à mão via `jszip` (zip válido,
  mimetype correto, XHTML por capítulo, nav) — nenhuma dependência de
  rede/binário externo. Rotas `GET /api/projects/[id]/export/{pdf,epub}`
  com verificação de propriedade do projeto.

## Testado de verdade

- `npm run build` — 0 erros, 0 warnings.
- `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — **45 testes passando** (0 falhas), incluindo:
  - Testes de integração reais (Postgres) para as etapas 4-11 — outline,
    capítulos (criação/edição/substituição), página de vendas (com
    detecção de slug duplicado — caso de erro), copy, roteiro de vídeo,
    grupos (incluindo o caso "base vazia" e o de seleção/remoção), e
    finalização do projeto.
  - Teste explícito de **isolamento por usuário (IDOR)** cobrindo outline,
    capítulos e copy — um usuário nunca acessa dado de projeto alheio,
    mesmo sabendo o ID exato.
  - `AnthropicAIService`: fluxo feliz (mock de `fetch`) e 3 fluxos de
    erro (sem chave, API retorna erro HTTP, resposta não é JSON válido).
  - Webhook Applyfy: garante que a rota **nunca retorna sucesso** sem
    conseguir validar, e que nenhuma assinatura é ativada como efeito
    colateral de um POST arbitrário. `activateSubscriptionFromPayment`:
    fluxo feliz (MONTHLY com expiração ~30 dias, LIFETIME sem expiração)
    e fluxos de erro (pagamento recusado → cancela assinatura; gatewayRef
    desconhecido → não aplica nada).
  - Geração de PDF/EPUB: valida assinatura real de arquivo (`%PDF-`,
    `PK\x03\x04`) e estrutura interna do EPUB (um XHTML por capítulo).
- **Smoke test HTTP de ponta a ponta**, rodado manualmente contra o build
  de produção: registro real → cookie de sessão → `GET /assinatura`
  autenticado mostra os planos reais e a mensagem honesta de bloqueio →
  `POST /projetos/novo` cria projeto real → wizard etapa 1 carrega nichos
  reais do banco → `POST /api/webhooks/applyfy` confirmado retornando
  **501** com mensagem clara (nunca 200).

## Isolamento por usuário (diretriz de continuidade)

Toda nova query em `lib/db/` que lê/escreve dado de projeto passa por
`findProjectOwnedByUser(projectId, userId)` antes de qualquer efeito — o
mesmo padrão da Fase 1, agora coberto por teste explícito também nas
etapas 4-11 (não só nas 1-3).

## Pendências reais para a Fase 3+

| Item | Bloqueio |
|---|---|
| Applyfy (checkout/webhook de verdade) | Falta a doc técnica (`app.applyfy.com.br/docs`, atrás de login) |
| Renderização de vídeo (avatar/voz) | Falta escolher e configurar um provedor (HeyGen, D-ID, Synthesia...) |
| Curadoria de grupos Facebook/WhatsApp | Falta popular `facebook_groups`/`whatsapp_groups` manualmente (CRUD já funciona) |
| Gate de assinatura ativa nas rotas | `lib/auth/require-subscription.ts` já existe, mas não é aplicado — ligá-lo bloquearia todo mundo enquanto a Applyfy não ativa assinaturas de verdade |

---

# Fase 3 — Gate de assinatura, vídeo (HeyGen), segurança, UI/UX

## O que foi implementado de verdade

- **Gate de assinatura ligado nas rotas de criação do wizard**, em duas
  camadas de defesa:
  1. Nível de página (`requireActiveSubscription`) — redireciona para
     `/assinatura?required=true` antes de renderizar `/projetos/novo` e
     `/projetos/[id]`.
  2. Nível de Server Action (`requireOwnedProjectWithSubscription`) —
     aplicado em **todas** as actions que mutam dados do wizard (outline,
     capítulos, página de vendas, copy, vídeo, grupos, finalização).
     Necessário porque Server Actions são endpoints HTTP próprios; proteger
     só a página deixaria a action chamável diretamente.
  - `/dashboard`, `/projetos` (listagem), `/assinatura` e `/configuracoes`
    continuam acessíveis sem assinatura ativa (decisão de escopo: "rotas
    de criação do wizard", não a área autenticada inteira).
- **Script `npm run grant-subscription -- <email> <MONTHLY|LIFETIME>`**
  (`scripts/grant-subscription.ts`) para conceder assinatura manualmente
  em dev/QA/staging — nunca deve virar rota HTTP do app.
- **Vídeo com IA — renderização real via HeyGen** (`lib/services/video/heygen.ts`),
  contra a API pública documentada:
  - `POST /v2/video/generate` (criação), autenticado via header `X-Api-Key`.
  - `GET /v1/video_status.get` (status/URL final), usado via polling manual
    (botão "Verificar status" na etapa 9 — não há fila/cron neste projeto).
  - Webhook (`handleWebhook`) implementado, mas com ressalva explícita no
    código: o schema exato do payload de webhook da HeyGen não está tão
    claramente documentado quanto os endpoints de criação/status, então
    ele assume o mesmo formato do endpoint de status. **Confirmar contra
    o payload real antes de habilitar o webhook em produção.**
- **Segurança:**
  - Rate limiting real (backed pelo banco, não em memória — necessário
    para funcionar corretamente em serverless com múltiplas instâncias)
    em `loginAction`, `registerAction` e `forgotPasswordAction`
    (`lib/security/rate-limit.ts`, tabela `rate_limit_hits`).
  - Headers de segurança (`X-Frame-Options`, `X-Content-Type-Options`,
    `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`)
    em `next.config.ts`.
  - `prisma`/`@prisma/schema-engine-wasm`/`@prisma/query-compiler-wasm`
    movidos para `devDependencies` (não são importados por código de
    runtime) — reduz a superfície da única vulnerabilidade reportada pelo
    `npm audit` (`deepmerge-ts`, dentro do `@prisma/config`, usado só
    pela CLI).
  - Confirmado: nenhum `dangerouslySetInnerHTML`, nenhuma variável
    `NEXT_PUBLIC_` vazando segredo, todas as queries parametrizadas
    (herdado das fases anteriores).
- **UI/UX:** error boundaries (`app/global-error.tsx`, `app/(app)/error.tsx`),
  página 404 customizada, loading skeletons (dashboard, listagem de
  projetos, wizard), sidebar responsiva (colapsa em mobile via toggle
  puramente CSS, sem JS de cliente), indicador "Etapa X de 11" com barra
  de progresso no wizard, e painel de exportação com aviso de prontidão
  (avisa se há capítulos sem conteúdo antes de exportar).

## Testado de verdade

- `npm run build` — 0 erros, 0 warnings.
- `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — **63 testes passando**, incluindo os novos desta fase:
  - Gate de assinatura: bloqueia sem assinatura, bloqueia com assinatura
    `EXPIRED`, libera com `ACTIVE`, e confirma que ownership e assinatura
    são checks independentes (assinatura ativa não dá acesso ao projeto
    de outra pessoa).
  - `HeyGenVideoService`: fluxo feliz (mock), erro sem configuração, erro
    HTTP da API, mapeamento de status (`processing`/`completed`/`failed`),
    parsing de webhook e rejeição de payload inesperado.
  - Rate limiter: permite dentro do limite, bloqueia acima do limite,
    chaves isoladas entre si.
- **Smoke test HTTP de ponta a ponta**, rodado contra o build de
  produção: registro → `GET /projetos/novo` **sem** assinatura → 307 para
  `/assinatura?required=true` (bloqueio real, não simulado) →
  `npm run grant-subscription` → `GET /projetos/novo` **com** assinatura
  → 307 para o projeto recém-criado → `GET` no wizard → 200.

## Checklist de segurança

| Item | Status |
|---|---|
| Autenticação (senha com bcrypt, sessão opaca+DB revogável) | ✅ Fase 1 |
| Isolamento por usuário (IDOR) em toda query de projeto | ✅ Testado em todas as fases |
| Validação de input (zod) nos formulários | ✅ |
| SQL parametrizado em 100% das queries | ✅ |
| Proteção de rotas (2 camadas: proxy + página) | ✅ |
| Gate de assinatura (2 camadas: página + action) | ✅ Fase 3 |
| Rate limiting em login/cadastro/recuperação de senha | ✅ Fase 3 (backed pelo banco) |
| Headers de segurança (X-Frame-Options, HSTS, etc.) | ✅ Fase 3 |
| CSRF em Server Actions | ✅ Nativo do Next.js (checagem de Origin) — nada a implementar |
| Cookies de sessão (`HttpOnly`, `Secure` em produção, `SameSite=lax`) | ✅ Fase 1 |
| Secrets fora do frontend (nenhum `NEXT_PUBLIC_` sensível) | ✅ Confirmado |
| `npm audit` (dependências de produção) | ⚠️ 1 advisory em `@prisma/config` (dev-only, não afeta runtime) — resolve ao atualizar Prisma |
| CAPTCHA/anti-bot no cadastro | ❌ Pendente — recomendado antes de abrir cadastro público (ex.: Cloudflare Turnstile) |
| 2FA | ❌ Não implementado — considerar para versão futura |
| Verificação de e-mail no cadastro | ❌ Não implementado — hoje qualquer e-mail é aceito sem confirmação |
| Webhook Applyfy — verificação de assinatura | ❌ Pendente (bloqueado pela doc da Applyfy) |
| Webhook HeyGen — schema confirmado | ⚠️ Assumido, não confirmado contra payload real |

## Checklist de deploy (Vercel + PostgreSQL)

### Antes de qualquer deploy

1. **Banco de dados gerenciado**: Vercel Functions são serverless/efêmeras
   — não rode Postgres na própria Vercel. Use um provedor com pooling de
   conexão (Neon, Supabase, RDS Proxy). Como este projeto usa `pg.Pool`
   direto (não Prisma Client — ver seção da Fase 1), configure
   `DATABASE_URL` apontando para o **connection pooler** do provedor
   (ex.: porta 6543 no Neon/Supabase via PgBouncer), não a conexão direta,
   para não esgotar conexões sob carga de múltiplas functions.
1.5. **Redis gerenciado + worker separado** (Fase 4): configure `REDIS_URL`
   apontando para um Redis gerenciado (Upstash, Redis Cloud) e faça deploy
   de `worker/chapters-worker.ts` como processo de longa duração num
   provedor separado da Vercel (Railway/Render/Fly.io/VPS) — ver seção
   "Fila assíncrona" acima. Sem isso, a geração de capítulos fica
   permanentemente em `QUEUED`.
2. Rode TODAS as migrations, em ordem, contra o banco de produção antes
   do primeiro deploy:
   ```bash
   for f in prisma/migrations/*/migration.sql; do psql "$DATABASE_URL" -f "$f"; done
   ```
   (hoje são 5: `0001_init`, `0002_rate_limiting`, `0003_chapter_queue`,
   `0004_email_verification`, `0005_ebook_exports`)
3. Rode `npm run db:seed` uma vez (nichos/subnichos).
3.5. **(Opcional) Storage S3/R2**: crie o bucket antes do deploy e
   configure `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`/`S3_BUCKET_NAME`
   (e `S3_ENDPOINT` se for R2). Sem isso, PDF/EPUB continuam funcionando
   normalmente, só sem cache — ver seção "Storage de arquivos" acima.
4. Configure todas as variáveis de `.env.example` no painel da Vercel
   (Project Settings → Environment Variables), separando Production/
   Preview/Development.
5. Gere um `SESSION_SECRET` forte de produção (`openssl rand -base64 32`)
   — nunca reutilize o valor de desenvolvimento.
6. Configure `APP_URL` com o domínio real de produção (usado em links de
   e-mail e nos callbacks de checkout/webhook).
7. Configure um provedor de e-mail real (`EMAIL_PROVIDER=resend` + chave)
   — hoje só existe o provider de console, que não envia e-mail de
   verdade. Sem isso, recuperação de senha não funciona em produção.

### 🛑 Bloqueio para produção com clientes reais

**Não divulgue o link de cadastro/assinatura para clientes pagantes reais
enquanto a Applyfy não estiver implementada.** Com o gate de assinatura
ligado (Fase 3) e nenhum gateway de pagamento funcional, não existe
caminho legítimo para alguém pagar e ganhar acesso — a única forma de
liberar acesso hoje é o script administrativo `grant-subscription`, que é
uma ferramenta operacional, não um fluxo de vendas. Isso é seguro para
deploy em staging/demo (equipe interna, provas de conceito), mas não para
abrir ao público pagante.

### Após o deploy

8. Teste o fluxo completo em produção: cadastro → `grant-subscription` →
   wizard → geração de PDF/EPUB.
9. Configure alertas de erro (Vercel já captura logs de function; considere
   integrar Sentry ou similar para não depender só de `console.error`).
10. Revise os limites de rate limiting (`lib/security/rate-limit.ts`) —
    os valores atuais (10 tentativas/15min em login, etc.) são um ponto de
    partida razoável, ajuste conforme o volume real de tráfego.
11. Quando a Applyfy estiver implementada: configure o webhook dela
    apontando para `https://SEU_DOMINIO/api/webhooks/applyfy`, teste com
    um pagamento real de baixo valor antes de abrir ao público, e só
    então remova (ou restrinja) o uso do `grant-subscription` em produção.

## Pendências reais para a Fase 4+

| Item | Bloqueio |
|---|---|
| Applyfy (checkout/webhook de verdade) | Doc técnica atrás de login |
| Confirmar schema do webhook HeyGen | Precisa configurar um webhook real na conta HeyGen e inspecionar o payload |
| Storage de arquivos (S3/R2) | Não configurado — hoje PDF/EPUB são gerados sob demanda a cada download, não persistidos |
| Verificação de e-mail / CAPTCHA no cadastro | Não implementado, recomendado antes de abrir cadastro público |
| Fila assíncrona (BullMQ/Redis) para geração de capítulos/vídeo | Hoje é síncrono dentro da própria Server Action — funciona, mas pode esbarrar em timeout de function para e-books muito longos |

---

# Fase 4 (em andamento) — Fila assíncrona (BullMQ + Redis)

Primeiro item da lista de pendências pós-Fase-3, priorizado por ser o
único risco real de quebrar em produção mesmo sem nenhuma chave de API
configurada (timeout de function da Vercel em e-books longos).

## O que foi implementado de verdade

- **Geração de capítulos movida para fila assíncrona** (`lib/queue/`):
  - Produtor (`chapter-generation-queue.ts`) — roda dentro do Next.js,
    usado por `generateAllChaptersAction` e `regenerateChapterAction`
    (`app/(app)/projetos/[id]/actions-chapters.ts`). Só enfileira (escrita
    rápida no Redis), sem risco de timeout mesmo com muitos capítulos.
  - Processador puro (`process-chapter-job.ts`) — a lógica de gerar (ou
    regenerar) o conteúdo do capítulo e persistir no banco, testável de
    forma isolada, sem depender do BullMQ Worker em si.
  - Worker standalone (`worker/chapters-worker.ts`) — processo Node
    separado, com `npm run worker:chapters` para rodar localmente.
- **Novo status `QUEUED`** no capítulo (schema + migration `0003_chapter_queue`),
  com coluna `jobId` para rastrear o job BullMQ correspondente.
- **Auto-cura**: se um job falha (ex.: IA não configurada) ou some da fila
  (worker caiu no meio, job expirou), o capítulo volta para `PENDING` —
  nunca fica preso em `QUEUED` para sempre. Isso é tratado tanto no próprio
  processador (`processChapterGenerationJob`, caminho normal) quanto numa
  action de "Atualizar status" na UI (`refreshChapterJobsStatusAction`,
  rede de segurança para o caso do worker ter caído sem rodar o `catch`).
- **UI atualizada**: estado `QUEUED` visível por capítulo, aviso de que a
  geração roda em segundo plano, botão "Atualizar status".

## ⚠️ Implicação de infraestrutura — leia antes de fazer deploy

**O worker (`worker/chapters-worker.ts`) precisa rodar como processo Node
persistente, SEPARADO da Vercel.** Vercel Functions são efêmeras — vivem
só durante uma requisição e não conseguem ficar escutando uma fila
indefinidamente. Isso significa que este projeto passa a ter **dois
serviços de deploy**, não um:

1. **App Next.js** → Vercel (como antes).
2. **Worker** → precisa de um processo de longa duração em outro lugar:
   Railway, Render, Fly.io, ou uma VPS pequena com `pm2`/`systemd`. Ele se
   conecta à MESMA `REDIS_URL` e à MESMA `DATABASE_URL` que o app.

Sem o worker rodando, os jobs ficam acumulados no Redis esperando — nada
quebra, mas os capítulos nunca saem de `QUEUED`. A UI já assume isso e
não finge que a geração terminou; ela mostra "Na fila de geração..." até
o worker de fato processar.

## Testado de verdade

- `npm run build` — 0 erros, 0 warnings.
- `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — **68 testes passando**, incluindo um teste de
  integração que sobe um **Worker BullMQ real** contra Redis local,
  processa um job de ponta a ponta e confirma o estado final no Postgres
  — não é só o produtor sendo testado isoladamente.
- **Smoke test HTTP de ponta a ponta com os dois processos reais rodando
  ao mesmo tempo** (Next.js server + worker standalone): disparei "Gerar
  todos os capítulos" via POST real (replicando o Server Action da UI),
  confirmei que o worker (processo separado) pegou o job e — como não há
  `AI_PROVIDER_API_KEY` configurada neste ambiente — falhou como esperado
  e reverteu o capítulo para `PENDING` automaticamente, com o erro
  registrado em `ai_generations`. Prova o pipeline completo, inclusive o
  caminho de erro/auto-cura, não só o caminho feliz.

## Correção lateral encontrada no caminho

O pacote `server-only` só resolve sem erro sob a condition `react-server`
que o **build** do Next.js define — fora dele (Vitest, ou o worker rodando
via `tsx`), ele sempre lança erro, mesmo em código 100% server-side.
Como `lib/services/ai/*` precisa ser importado tanto pelo app quanto pelo
worker, removi o guard `server-only` desses arquivos especificamente
(nunca são alcançáveis por um Client Component de qualquer forma — só são
chamados a partir de Server Actions e do worker), documentando o motivo
no próprio arquivo.

## Próximos passos (ordem já combinada)

1. ~~Fila assíncrona (BullMQ + Redis)~~ ✅
2. Verificação de e-mail no cadastro
3. Storage de arquivos (S3/R2) para persistir PDF/EPUB gerados
4. Arquitetura de CAPTCHA (Cloudflare Turnstile) no cadastro

---

# Fase 4 (continuação) — Verificação de e-mail no cadastro

Segundo item da lista de pendências pós-Fase-3.

## O que foi implementado de verdade

- **Cadastro agora envia e-mail de verificação** (`registerAction`), reaproveitando
  o mesmo padrão de token opaco+hash com expiração já usado na recuperação
  de senha (`lib/db/email-verification-tokens.ts`, tabela
  `email_verification_tokens`, migration `0004_email_verification`).
- **Decisão de escopo deliberada: verificação não bloqueia o uso do app.**
  O cadastro continua criando sessão e redirecionando direto para o
  dashboard, exatamente como antes (rotas de auth já homologadas não
  mudaram de comportamento). Em vez de bloquear, um banner persistente
  aparece no layout autenticado (`components/layout/verify-email-banner.tsx`)
  enquanto `emailVerifiedAt` for nulo, com botão de reenvio.
- **`GET /verify-email/[token]`** consome o token (padrão comum para links
  de confirmação — o clique no link já é a confirmação, sem precisar de
  formulário). Token de uso único, expira em 24h, mensagens claras para
  inválido/expirado/já confirmado.
- **Reenvio limitado por rate limit** (3 tentativas/15min por usuário,
  usando a mesma infra de rate limiting da Fase 3).
- Falha ao enviar o e-mail de verificação **nunca quebra o cadastro** —
  é logada e o usuário pode simplesmente pedir reenvio depois.

## Testado de verdade

- `npm run build` — 0 erros, 0 warnings. `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — **78 testes passando**, incluindo os 10 novos: token
  válido/expirado/já usado, invalidação em lote, fluxo completo de
  `verifyEmailByToken` (sucesso, token inexistente, expirado, e-mail já
  verificado — sem lançar exceção em nenhum caso).
- **Smoke test HTTP de ponta a ponta com o link real**: registrei um
  usuário via `curl`, confirmei o banner aparecendo no dashboard,
  **extraí o link de verificação de verdade do log do servidor** (o
  provider de e-mail de console loga o link em vez de enviar — ver Fase 1),
  acessei o link via `curl`, confirmei `emailVerifiedAt` preenchido no
  Postgres e o banner sumindo do dashboard, e confirmei que reusar o
  mesmo token é corretamente rejeitado.

## Nota sobre estabilidade do ambiente de teste

Durante esta fase, uma leva de testes deu timeout porque o Redis do
sandbox onde trabalho tinha caído entre execuções (ambiente efêmero,
não é um bug de código). Ao restartar o serviço os 78 testes passaram
normalmente. Ainda assim, aproveitei para adicionar limpeza defensiva
(`queue.obliterate()`) no teardown do teste de fila, para não acumular
jobs órfãos no Redis entre execuções repetidas.

## Próximos passos (ordem já combinada)

1. ~~Fila assíncrona (BullMQ + Redis)~~ ✅
2. ~~Verificação de e-mail no cadastro~~ ✅
3. Storage de arquivos (S3/R2) para persistir PDF/EPUB gerados
4. Arquitetura de CAPTCHA (Cloudflare Turnstile) no cadastro

---

# Fase 4 (continuação) — Storage de arquivos (S3/R2)

Terceiro item da lista de pendências pós-Fase-3.

## O que foi implementado de verdade

- **`StorageService`** (`lib/services/storage/`) implementado contra o
  AWS SDK v3, que funciona tanto para AWS S3 quanto para Cloudflare R2
  sem nenhuma mudança de código (R2 é compatível com a API do S3 — basta
  apontar `S3_ENDPOINT` para o endpoint da conta R2). Mesmo padrão das
  fases anteriores: erro claro (`StorageNotConfiguredError`) quando as
  variáveis de ambiente não estão definidas.
- **Downloads via URL pré-assinada com redirect (302)**, não streaming
  pelo Next.js — o navegador baixa direto do storage, que é o ganho de
  performance/custo que motivou esta mudança (menos carga na function).
- **Cache automático com invalidação por conteúdo**: cada projeto tem no
  máximo um PDF e um EPUB salvos (`ebook_exports`, migration
  `0005_ebook_exports`). Antes de servir do cache, comparamos
  `generatedAt` contra a última alteração relevante do conteúdo (outline,
  capítulos, configuração — não `project.updatedAt`, que muda por motivos
  não relacionados ao conteúdo, como só navegar de etapa). Se o conteúdo
  mudou depois do último export, gera de novo automaticamente.
- **Fallback honesto quando o storage não está configurado**: a
  exportação continua funcionando exatamente como nas fases anteriores
  (gera na hora, serve direto, sem cache) — a feature de cache é aditiva,
  nunca quebra o que já funcionava.
- Resumo do projeto agora mostra a data da última geração de cada
  formato, quando há cache disponível.

## 🐛 Bug real encontrado e corrigido no caminho

O `pdfkit` carrega arquivos de fonte (`.afm`) do disco em runtime através
de um caminho relativo dentro do próprio pacote. **Isso funcionava em
todos os testes (`vitest`) e não aparecia em nenhum smoke test anterior
porque nenhum deles tinha exercitado a rota de PDF contra o build real de
produção com Turbopack** — o Turbopack tenta empacotar essa leitura
dinâmica de arquivo e reescreve o caminho para um endereço virtual que
não existe (`/ROOT/node_modules/pdfkit/js/data/Helvetica.afm`), quebrando
a geração de PDF com um 500 só em produção. Corrigido marcando `pdfkit`
como pacote externo (`serverExternalPackages` em `next.config.ts`), que
faz o Next não empacotar o pacote — ele volta a ser resolvido via
`require` normal do Node contra o `node_modules` real. Confirmado via
smoke test HTTP real contra `npm run start` (não só testes unitários).

## Testado de verdade

- `npm run build` — 0 erros, 0 warnings. `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — **93 testes passando**, incluindo os 15 novos:
  - Repositório `ebook_exports`: criação, upsert idempotente por
    projeto+formato, PDF e EPUB como registros independentes.
  - `getContentLastModified`: reflete a última mudança entre
    outline/capítulos/config; lógica de "cache válido vs. desatualizado"
    testada nos dois sentidos (export mais novo que a edição = válido;
    export mais antigo que a edição = precisa regenerar).
  - `S3StorageService`: AWS SDK mockado — upload, URL pré-assinada com
    nome de arquivo para download, delete, e erro claro sem configuração.
  - `getOrGenerateExport`: fallback para buffer direto sem S3 configurado
    (nada fica em cache, como esperado), isolamento por usuário (projeto
    de outro usuário retorna `null`), e — importante — **erro real de
    conexão nunca é mascarado como sucesso** (credenciais "configuradas"
    mas apontando para lugar nenhum propagam exceção de verdade).
- **Smoke test HTTP de ponta a ponta contra o build de produção real**
  (`npm run start`, sem S3 configurado neste ambiente): registrei um
  usuário, concedi assinatura, criei um projeto com capítulo real via
  SQL, baixei o PDF (200, assinatura `%PDF-` confirmada, 2533 bytes) e o
  EPUB (200, assinatura `PK` confirmada) — foi exatamente este teste que
  revelou o bug do `pdfkit` acima, que nenhum teste unitário pegaria.

## Nota sobre o design de cache

Deliberadamente NÃO uso `project.updatedAt` para decidir se o cache está
válido, porque esse campo é tocado por ações que não mudam o conteúdo
exportado (ex.: `advanceProjectStep` ao só navegar de etapa). Uso
`GREATEST(outline.updatedAt, MAX(chapter.updatedAt), config.updatedAt)`
como proxy mais preciso de "o PDF/EPUB ficaria diferente se eu gerasse de
novo agora".

## Próximos passos (ordem já combinada)

1. ~~Fila assíncrona (BullMQ + Redis)~~ ✅
2. ~~Verificação de e-mail no cadastro~~ ✅
3. ~~Storage de arquivos (S3/R2)~~ ✅
4. Arquitetura de CAPTCHA (Cloudflare Turnstile) no cadastro

---

# Fase 4 (continuação) — CAPTCHA no cadastro (Cloudflare Turnstile)

Quarto e último item da lista de pendências pós-Fase-3.

## O que foi implementado de verdade

- **`CaptchaService`** (`lib/services/captcha/`) contra a API pública e
  documentada do Cloudflare Turnstile
  (`POST https://challenge.cloudflare.com/turnstile/v0/siteverify`).
  Mesmo padrão de todas as integrações externas deste projeto: erro claro
  (`CaptchaNotConfiguredError`) quando `TURNSTILE_SECRET_KEY` não está
  definida.
- **Widget client-side condicional** (`components/ui/turnstile-widget.tsx`):
  só renderiza (script + `<div class="cf-turnstile">`) se
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` estiver definida. A site key é pública
  por natureza (é assim que o Turnstile identifica o site — não é
  segredo), por isso vai com prefixo `NEXT_PUBLIC_`; a secret key nunca
  leva esse prefixo e fica só no backend.
- **`registerAction` verifica o CAPTCHA quando configurado**, e segue
  funcionando exatamente como antes desta etapa quando não está — a
  lógica de decisão foi extraída para `verifyRegistrationCaptcha`
  (`app/(auth)/actions.ts`), uma função pura sem dependência de
  `headers()`/`cookies()`/`redirect()` do Next, especificamente para dar
  para testar via `vitest` sem precisar simular todo o contexto de
  requisição do Next (chamar a Server Action inteira fora de um request
  real quebra em `headers()` antes de chegar à lógica de CAPTCHA).
- Rate limiting de cadastro (Fase 3) continua ativo em paralelo — CAPTCHA
  e rate limit são complementares, não um substitui o outro.

## Testado de verdade

- `npm run build` — 0 erros, 0 warnings. `npx eslint .` — 0 erros, 0 warnings.
- `npx vitest run` — **102 testes passando**, incluindo os 9 novos:
  `TurnstileCaptchaService` (fetch mockado: sucesso, token rejeitado,
  token vazio sem nem chamar a API, erro HTTP da API, sem configuração) e
  `verifyRegistrationCaptcha` (não configurado → segue; configurado sem
  token → bloqueia; token rejeitado → bloqueia e grava em `audit_logs`;
  token válido → segue).
- **Smoke test HTTP de ponta a ponta contra o build de produção real**,
  provando os dois lados do comportamento condicional:
  - **Sem nenhuma chave configurada**: `GET /register` confirma que o
    widget NÃO aparece no HTML; `POST /register` sem token cria a conta
    normalmente (303 + cookie de sessão) — zero regressão no fluxo já
    homologado.
  - **Com a site key pública configurada** (usei uma das chaves de teste
    que a própria Cloudflare publica oficialmente para isso,
    `1x00000000000000000000AA` — não é segredo, é documentada para
    sandbox): `GET /register` confirma o widget renderizando com o
    `data-sitekey` correto e o script do Cloudflare carregado.
- **Limitação honesta**: não consegui testar a verificação server-side
  contra a API real do Turnstile (`challenge.cloudflare.com`) neste
  ambiente — o sandbox onde trabalho bloqueia esse domínio na rede
  (mesma limitação documentada na Fase 1 para `binaries.prisma.sh`). A
  lógica de verificação em si está coberta por testes com `fetch`
  mockado seguindo exatamente o contrato de resposta documentado pela
  Cloudflare; a chamada real só pode ser validada quando vocês
  configurarem `TURNSTILE_SECRET_KEY` de verdade.

## Próximos passos

Os 4 itens da lista combinada após a Fase 3 estão concluídos:

1. ~~Fila assíncrona (BullMQ + Redis)~~ ✅
2. ~~Verificação de e-mail no cadastro~~ ✅
3. ~~Storage de arquivos (S3/R2)~~ ✅
4. ~~Arquitetura de CAPTCHA (Cloudflare Turnstile)~~ ✅

Pendências reais que permanecem, sem invenção: Applyfy (doc bloqueada),
schema do webhook HeyGen (assumido, não confirmado), verificação de
e-mail poderia evoluir de soft-gate para obrigatória em pontos
sensíveis específicos se o produto decidir por isso, e — agora que
CAPTCHA está pronto — as chaves reais do Turnstile, Applyfy, IA e HeyGen
seguem sendo o único bloqueio para testar essas integrações de ponta a
ponta com dados reais.
