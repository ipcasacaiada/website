# SITE IPCC

Portal institucional e Área de Membros da Igreja Presbiteriana de Casa Caiada.

O frontend preserva o HTML, o CSS, os componentes e a identidade visual aprovados no protótipo do Lovable. A aplicação, porém, é independente: não usa pacote, integração, banco, hospedagem ou mecanismo de publicação do Lovable.

## Stack

- TanStack Start, React, TypeScript e Vite
- Tailwind CSS 4
- Cloudflare Workers com D1 para banco e sessões
- Autenticação própria por e-mail e senha (PBKDF2 + cookie HttpOnly)
- Implantação no Cloudflare Workers

## Desenvolvimento local

1. Instale as dependências:

```bash
npm install
```

2. Crie o banco D1 (uma vez) e guarde o ID retornado:

```bash
npx cf d1 create website
```

3. Aplique as migrações no D1 local:

```bash
npx cf d1 migrations apply <DATABASE_ID> --local
```

4. Inicie o servidor:

```bash
npm run dev
```

Com o servidor iniciado, acesse [http://localhost:3000](http://localhost:3000).

## Implantação no Cloudflare Workers

O build é empacotado para o runtime do Cloudflare Workers pelo `@cloudflare/vite-plugin`, configurado em `vite.config.ts` e `cloudflare.config.ts`.

```bash
npx cf auth login # apenas uma vez
npx cf d1 migrations apply <DATABASE_ID> --remote
npm run deploy
```

`npm run deploy` executa `cf deploy`, que gera o build e publica o Worker. Para validar o empacotamento sem publicar, rode `npx cf deploy --dry-run`.

Com os secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` e a variable `CLOUDFLARE_D1_DATABASE_ID` configurados no environment `production` do GitHub, merges na branch `main` aplicam as migrações e publicam automaticamente pelo GitHub Actions.

## Ambientes

- Repositório GitHub: `arthurlma/site-ipcc` (privado).
- Banco: Cloudflare D1 `website`, binding `DB`.
- Schema e dados iniciais: `migrations/`.
- Sessões e credenciais: D1; senhas protegidas com PBKDF2-SHA256.
- Autenticação de deploy: `npx cf auth login`.

## Organização dos trabalhos

- `#0000`: fundação técnica independente e contrato inicial do banco.
- `#0001`: restauração fiel do frontend visual aprovado, sem dependências do Lovable.
- Cada nova conversa/funcionalidade recebe um número crescente (`#0001`, `#0002`...).
- Branches seguem `feature/NNNN-descricao`.
- Commits começam por `#NNNN - descrição`.

Leia também [arquitetura](docs/architecture.md), [operação do projeto](docs/operations.md), [especificação do produto](docs/product-spec.md), [auditoria do legado Lovable](docs/audit-lovable.md) e [baseline visual](docs/visual-baseline.md).
