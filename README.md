# SITE IPCC

Portal institucional e Área de Membros da Igreja Presbiteriana de Casa Caiada.

O frontend preserva o HTML, o CSS, os componentes e a identidade visual aprovados no protótipo do Lovable. A aplicação, porém, é independente: não usa pacote, integração, banco, hospedagem ou mecanismo de publicação do Lovable.

## Stack

- Vue 3, Vue Router, TypeScript e Vite
- Tailwind CSS 4 com DaisyUI
- Hono no Cloudflare Workers
- Cloudflare D1 para banco e sessões, Cloudflare R2 para uploads
- Autenticação própria por e-mail e senha (PBKDF2 + cookie HttpOnly)
- Resend para confirmação de e-mail e recuperação de senha

## Desenvolvimento local

1. Instale as dependências:

```bash
npm install
```

2. Configure os secrets locais:

```bash
cp .dev.vars.example .dev.vars
```

Preencha `RESEND_API_KEY` com uma chave do [Resend](https://resend.com/api-keys). O remetente `EMAIL_FROM` está definido em `cloudflare.config.ts`; para testes locais, o Resend permite usar `onboarding@resend.dev` apenas para o e-mail da própria conta, sobrescrevendo `EMAIL_FROM` no `.dev.vars`.

3. Crie o banco D1 (uma vez) e guarde o ID retornado:

```bash
npx cf auth login
npx cf d1 create website
```

4. Aplique as migrações no D1 local:

```bash
npx cf d1 migrations apply <DATABASE_ID> --local
```

O `vite dev` não aplica migrações automaticamente. O D1 local é um estado separado em `.cloudflare/state`; rode `--local` de novo sempre que novas migrações forem adicionadas.

5. Inicie o servidor:

```bash
npm run dev
```

Com o servidor iniciado, acesse [http://localhost:3000](http://localhost:3000).

## Ambientes e implantação

O projeto tem dois ambientes independentes na mesma conta Cloudflare:

| Ambiente | Branch                   | Worker                 | D1                | R2                     |
| -------- | ------------------------ | ---------------------- | ----------------- | ---------------------- |
| Staging  | `master` (branch padrão) | `ipcasacaiada-staging` | `website-staging` | `ipcasacaiada-staging` |
| Produção | `production`             | `ipcasacaiada`         | `website`         | `ipcasacaiada`         |

O modo do `cloudflare.config.ts` (`staging` ou `production`) seleciona o Worker e os recursos. O GitHub Actions valida todo push, pull request e entrada na merge queue e:

- em pushes para `master`, aplica as migrações e publica em staging;
- em pushes para `production`, aplica as migrações e publica em produção;
- permite deploy manual por **Actions → CI → Run workflow**, escolhendo o ambiente.

O job de produção usa o environment `production` do GitHub; o de staging usa o environment `staging`. Configure em cada environment os secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` e a variable `CLOUDFLARE_D1_DATABASE_ID` (usada pelas migrações). Recomenda-se exigir revisores no environment `production`.

O frontend Vue é uma SPA estática e a API roda no Worker (`src/worker.ts`), empacotados pelo `@cloudflare/vite-plugin` conforme `vite.config.ts` e `cloudflare.config.ts`. Para validar o empacotamento sem publicar:

```bash
npm run build -- --mode staging
npx cf deploy --dry-run --prebuilt --mode staging
```

Para publicar manualmente a partir da sua máquina:

```bash
npx cf auth login # apenas uma vez
npx cf d1 migrations apply <DATABASE_ID>
npm run build -- --mode staging # ou production
npx cf deploy --prebuilt --mode staging # ou production
```

Antes de usar os fluxos de e-mail, configure `RESEND_API_KEY` como secret de cada Worker no dashboard. O remetente `EMAIL_FROM` fica versionado em `cloudflare.config.ts`.

### Primeira configuração dos recursos

```bash
npx cf d1 create website
npx cf d1 create website-staging
npx cf r2 buckets create --name ipcasacaiada
npx cf r2 buckets create --name ipcasacaiada-staging
```

Anote os IDs retornados por `cf d1 create` e cadastre-os como `CLOUDFLARE_D1_DATABASE_ID` nos environments `production` e `staging`. As migrações exigem o UUID do banco.

## Ambientes

- Repositório GitHub: `ipcasacaiada/website` (privado).
- Bancos: Cloudflare D1 `website` (produção) e `website-staging` (staging), binding `DB`.
- Buckets: Cloudflare R2 `ipcasacaiada` (produção) e `ipcasacaiada-staging` (staging), binding `UPLOADS`.
- Schema: `migrations/0001_initial.sql` (usuários, sessões, tokens, solicitações e mensagens).
- Sessões e credenciais: D1; senhas protegidas com PBKDF2-SHA256.
- E-mails transacionais: Resend; `EMAIL_FROM` versionado em `cloudflare.config.ts` e `RESEND_API_KEY` configurada em cada Worker pelo dashboard.
- Autenticação de deploy: `npx cf auth login` ou `CLOUDFLARE_API_TOKEN`.

## Organização dos trabalhos

- `#0000`: fundação técnica independente e contrato inicial do banco.
- `#0001`: restauração fiel do frontend visual aprovado, sem dependências do Lovable.
- Cada nova conversa/funcionalidade recebe um número crescente (`#0001`, `#0002`...).
- Branches seguem `feature/NNNN-descricao`.
- Commits começam por `#NNNN - descrição`.

Leia também [arquitetura](docs/architecture.md), [operação do projeto](docs/operations.md), [especificação do produto](docs/product-spec.md), [auditoria do legado Lovable](docs/audit-lovable.md) e [baseline visual](docs/visual-baseline.md).
