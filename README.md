# SITE IPCC

Portal institucional e Área de Membros da Igreja Presbiteriana de Casa Caiada.

O frontend preserva o HTML, o CSS, os componentes e a identidade visual aprovados no protótipo do Lovable. A aplicação, porém, é independente: não usa pacote, integração, banco, hospedagem ou mecanismo de publicação do Lovable.

## Stack

- TanStack Start, React, TypeScript e Vite
- Tailwind CSS 4
- Cloudflare Workers com D1 para banco e sessões
- Autenticação própria por e-mail e senha (PBKDF2 + cookie HttpOnly)
- Resend para confirmação de e-mail e recuperação de senha
- Implantação no Cloudflare Workers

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

## Implantação no Cloudflare Workers

O build é empacotado para o runtime do Cloudflare Workers pelo `@cloudflare/vite-plugin`, configurado em `vite.config.ts` e `cloudflare.config.ts`.

```bash
npx cf auth login # apenas uma vez
npx cf d1 migrations apply <DATABASE_ID>
npm run deploy
```

Antes do primeiro deploy, configure `RESEND_API_KEY` como secret do Worker no dashboard: **Workers & Pages → ipcasacaiada → Settings → Variables and Secrets → Add**. O remetente `EMAIL_FROM` fica versionado em `cloudflare.config.ts`. Para validar o empacotamento sem publicar, rode `npx cf deploy --dry-run`.

Em produção, o job de deploy do GitHub Actions aplica as migrações pendentes antes de publicar. Sem `--local`, o `cf d1 migrations apply` atua no banco remoto; use `<DATABASE_ID>` no formato UUID (nomes e bindings não são aceitos).

Com os secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` e a variable `CLOUDFLARE_D1_DATABASE_ID` (UUID do banco) configurados no environment `production` do GitHub, merges na branch `master` aplicam as migrações e publicam automaticamente pelo GitHub Actions. Para publicar sem um novo push, use **Actions → CI → Run workflow**.

## Ambientes

- Repositório GitHub: `arthurlma/site-ipcc` (privado).
- Banco: Cloudflare D1 `website`, binding `DB`.
- Schema e dados iniciais: `migrations/`.
- Sessões e credenciais: D1; senhas protegidas com PBKDF2-SHA256.
- E-mails transacionais: Resend; `EMAIL_FROM` versionado em `cloudflare.config.ts` e `RESEND_API_KEY` configurada no Worker pelo dashboard.
- Autenticação de deploy: `npx cf auth login`.

## Organização dos trabalhos

- `#0000`: fundação técnica independente e contrato inicial do banco.
- `#0001`: restauração fiel do frontend visual aprovado, sem dependências do Lovable.
- Cada nova conversa/funcionalidade recebe um número crescente (`#0001`, `#0002`...).
- Branches seguem `feature/NNNN-descricao`.
- Commits começam por `#NNNN - descrição`.

Leia também [arquitetura](docs/architecture.md), [operação do projeto](docs/operations.md), [especificação do produto](docs/product-spec.md), [auditoria do legado Lovable](docs/audit-lovable.md) e [baseline visual](docs/visual-baseline.md).
