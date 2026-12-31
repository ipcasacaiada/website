# Operação do projeto

## Desenvolvimento

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Site local: `http://localhost:3000`. O arquivo `.dev.vars` contém os secrets locais e é ignorado pelo Git.

Repositório GitHub: `https://github.com/ipcasacaiada/website`.

O modo padrão do desenvolvimento local é `development`, que usa a configuração de produção, mas todos os bindings são simulados localmente em `.cloudflare/state`. Nenhum recurso remoto é acessado. Para desenvolver com o modo `staging`, use `npm run dev -- --mode staging`; o Vite passa a ler `.dev.vars.staging`, se existir, antes de `.dev.vars`.

## Ambientes

O projeto usa uma única conta Cloudflare com recursos separados por ambiente:

| Ambiente | Branch de deploy         | Worker                 | D1                | R2                     |
| -------- | ------------------------ | ---------------------- | ----------------- | ---------------------- |
| Staging  | `master` (branch padrão) | `ipcasacaiada-staging` | `website-staging` | `ipcasacaiada-staging` |
| Produção | `production`             | `ipcasacaiada`         | `website`         | `ipcasacaiada`         |

O `cloudflare.config.ts` é uma função de `mode`. O modo `staging` seleciona o Worker e os recursos de staging; qualquer outro modo (inclusive `production` e `development`) seleciona produção. O CI passa `--mode staging` ou `--mode production` explicitamente no build e no deploy.

Enquanto não houver domínio customizado, cada Worker responde em `<nome>.<subdominio>.workers.dev` — por exemplo, `ipcasacaiada-staging.<subdominio>.workers.dev` para staging.

Fluxo de branches:

1. Desenvolvimento em branches `feature/NNNN-descricao` e pull requests para `master`.
2. Merge em `master` publica automaticamente em staging.
3. Para promover, abra um pull request de `master` para `production` e faça o merge. O merge publica em produção.
4. Para publicar sem um novo push, use **Actions → CI → Run workflow** e escolha o ambiente.

A branch `production` precisa existir no repositório e deve ser protegida. Configure revisores obrigatórios no environment `production` do GitHub para que o deploy de produção dependa de aprovação.

### Uma conta Cloudflare ou duas?

Para este projeto, uma conta é a opção recomendada. Workers, D1 e R2 já são recursos separados por nome dentro da conta; duas contas duplicariam cobrança, domínio/DNS, membros e configuração sem ganho prático.

Use tokens de API diferentes por environment do GitHub (`staging` e `production`). Ainda assim, permissões de D1 e R2 em token de conta são amplas: a barreira principal é o environment `production` com revisores obrigatórios. Duas contas Cloudflare só se justificam se houver exigência real de isolamento de segurança ou jurídico, em que um token de staging não possa alcançar produção. Nesse caso, cada environment aponta para uma conta e um token próprios.

## Cloudflare D1

- Bancos: `website` (produção) e `website-staging` (staging), binding `DB` em `cloudflare.config.ts`.
- Schema: `migrations/0001_initial.sql` (users, sessions, auth_tokens, requests, request_messages).
- Sessões: tabela `sessions`; somente o hash SHA-256 do token é armazenado.
- Tokens de e-mail: tabela `auth_tokens`; também armazenados apenas como hash, com uso único e expiração.
- Senhas: PBKDF2-SHA256 com salt individual (210.000 iterações).
- Autenticação e API: `src/server/auth.ts` e `src/server/api.ts` (Hono).

### Criar os bancos e aplicar migrações

```bash
npx cf auth login
npx cf d1 create website
npx cf d1 create website-staging
npx cf d1 migrations apply <DATABASE_ID> --local
npx cf d1 migrations apply <DATABASE_ID>
```

O `--local` usa o estado local em `.cloudflare/state`; sem ele, o comando altera o banco remoto. `<DATABASE_ID>` precisa ser o UUID do banco — nomes e bindings não são aceitos. Guarde os IDs retornados por `cf d1 create` ou consulte com `npx cf d1 list`.

O `vite dev` não aplica migrações automaticamente: rode `--local` de novo após criar o banco ou adicionar migrações. No CI, cada job aplica as migrações pendentes no banco remoto do seu ambiente antes de publicar.

### Promover um usuário

Novas contas entram como `visitor`. Para conceder um papel, atualize o campo `role` pelo D1:

```bash
npx cf d1 query <DATABASE_ID> --sql "UPDATE users SET role = 'admin' WHERE email = 'email@exemplo.com';"
```

## Cloudflare R2

- Buckets: `ipcasacaiada` (produção) e `ipcasacaiada-staging` (staging), binding `UPLOADS`.
- Reservado para uploads futuros; nenhum upload está implementado ainda.

Criação única:

```bash
npx cf r2 buckets create --name ipcasacaiada
npx cf r2 buckets create --name ipcasacaiada-staging
```

O `cf deploy` também provisiona o bucket se ele não existir. Para inspecionar:

```bash
npx cf r2 buckets list
```

## Resend

O envio de e-mails usa a API HTTP do Resend, sem SDK. A API key fica como secret de cada Worker (`RESEND_API_KEY`) e o remetente fica versionado em `cloudflare.config.ts` (`EMAIL_FROM`), com um nome de exibição diferente em staging.

- Crie uma API key em [resend.com/api-keys](https://resend.com/api-keys). Use chaves diferentes para staging e produção.
- Verifique um domínio em [resend.com/domains](https://resend.com/domains) e use um endereço desse domínio em `EMAIL_FROM`.
- Para testes locais, `onboarding@resend.dev` só entrega para o e-mail da própria conta Resend.
- O plano gratuito permite 100 e-mails por dia e 3.000 por mês; os fluxos têm intervalo mínimo de 60 segundos por conta.

### Configuração local

```bash
cp .dev.vars.example .dev.vars
```

```dotenv
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxx
# Opcional: sobrescreve o remetente definido em cloudflare.config.ts.
# EMAIL_FROM="IP Casa Caiada <nao-responda@seudominio.com>"
```

O `vite dev` carrega esses valores no binding `env` do Worker.

### Configuração nos Workers

No dashboard da Cloudflare, em **Workers & Pages**, adicione o secret `RESEND_API_KEY` separadamente em `ipcasacaiada` e `ipcasacaiada-staging`, em **Settings → Variables and Secrets**. O remetente `EMAIL_FROM` fica versionado em `cloudflare.config.ts`. O deploy preserva secrets existentes no Worker quando eles não são enviados por um arquivo de secrets.

## Cloudflare Workers

- Configuração do Worker: `cloudflare.config.ts`.
- Adaptação do build: `@cloudflare/vite-plugin` em `vite.config.ts`.
- Entrypoint do Worker: `src/worker.ts` (Hono em `src/server/api.ts`).
- Preview local do Worker: `npm run build && npm run preview`.
- Validação do bundle sem publicar: `npm run build -- --mode staging && npx cf deploy --dry-run --prebuilt --mode staging`.
- Publicação manual: `npx cf auth login` e depois `npm run deploy -- --mode staging` (ou `--mode production`).
- Tipos do Worker: `npm run cf-typegen`.

O `cf deploy` sem `--prebuilt` gera o build e publica. No CI, o build e o deploy são passos separados para que o mesmo artefato validado seja publicado.

## Deploy contínuo no GitHub Actions

O workflow `.github/workflows/ci.yml` valida todo push, pull request e entrada na merge queue. Em pushes para a branch padrão (`master`), o job `deploy-staging` roda depois de `validate` e:

1. aplica as migrações pendentes no D1 de staging;
2. gera o build com `--mode staging`;
3. publica com `cf deploy --prebuilt --mode staging`.

Em pushes para `production`, o job `deploy-production` faz o mesmo com o banco e o Worker de produção, usando `--mode production`.

Os dois jobs usam environments diferentes do GitHub (`staging` e `production`) e concorrência separada. O environment `production` pode exigir revisores; o `staging` não precisa.

Para disparar um deploy manualmente, abra **Actions → CI → Run workflow**, escolha a branch e o ambiente. O job `validate` roda antes e o job do ambiente escolhido publica a branch selecionada.

### Secrets e variáveis dos environments

Configure os mesmos nomes nos environments `staging` e `production`, em **Settings → Environments** (ou **Settings → Secrets and variables → Actions**, com o environment selecionado):

- Secret `CLOUDFLARE_API_TOKEN`: token de API com permissões de conta para **Workers Scripts: Edit**, **D1: Edit** e **R2: Edit**. O template **Edit Cloudflare Workers** pode ser usado como base, acrescentando D1 e R2. Use tokens diferentes por environment.
- Secret `CLOUDFLARE_ACCOUNT_ID`: ID da conta Cloudflare. É o mesmo nas duas se uma única conta for usada.
- Variable `CLOUDFLARE_D1_DATABASE_ID`: UUID do banco do environment (`website` em `production`, `website-staging` em `staging`).

O workflow usa essa variable apenas para aplicar migrações. O binding do Worker resolve o banco pelo nome definido em `ENVIRONMENTS` no `cloudflare.config.ts`.

O token não deve ser gravado no repositório. O ID do D1 não é sensível e pode ficar como variable. `RESEND_API_KEY` fica no Worker, configurada pelo dashboard; `EMAIL_FROM` fica em `cloudflare.config.ts`.

### Primeira configuração

```bash
npx cf auth login
npx cf d1 create website
npx cf d1 create website-staging
npx cf r2 buckets create --name ipcasacaiada
npx cf r2 buckets create --name ipcasacaiada-staging
npx cf d1 migrations apply <DATABASE_ID_PRODUCTION>
npx cf d1 migrations apply <DATABASE_ID_STAGING>
npm run deploy -- --mode production
npm run deploy -- --mode staging
```

Depois do primeiro deploy, cadastre `RESEND_API_KEY` nos dois Workers no dashboard (ou use `cf deploy --secrets-file`). Depois, crie a branch `production`, cadastre os secrets e a variable nos environments `staging` e `production` e faça merge em `master` para validar o fluxo de staging. A promoção para produção é um merge de `master` em `production`.

## Validação antes de commit

```bash
npm run lint
npm run typecheck
npm run build
npm audit
```

O GitHub Actions repete lint, verificação de tipos e build em cada push e pull request; o deploy acontece em pushes para `master` (staging), para `production` (produção) ou por execução manual (`workflow_dispatch`).
