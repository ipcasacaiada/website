# Operação do projeto

## Desenvolvimento

```bash
npm install
npm run dev
```

Site local: `http://localhost:3000`.

Repositório GitHub: `https://github.com/arthurlma/site-ipcc`.

## Cloudflare D1

- Banco: `website`, binding `DB` em `cloudflare.config.ts`.
- Schema: `migrations/0001_initial.sql`.
- Dados iniciais: `migrations/0002_seed.sql`.
- Sessões: tabela `sessions`; somente o hash SHA-256 do token é armazenado.
- Senhas: PBKDF2-SHA256 com salt individual (210.000 iterações).
- Autenticação: server functions em `src/server/auth.ts`.

### Criar o banco e aplicar migrações

```bash
npx cf auth login
npx cf d1 create website
npx cf d1 migrations apply <DATABASE_ID> --local
npx cf d1 migrations apply <DATABASE_ID> --remote
```

O `--local` usa o estado local em `.cloudflare/state`; `--remote` altera o banco de produção. Guarde o ID retornado por `cf d1 create` ou consulte com `npx cf d1 list`.

### Promover um usuário

Novas contas entram como `visitor`. Para conceder um papel, insira o registro em `user_roles` pelo D1:

```bash
npx cf d1 query <DATABASE_ID> --sql "INSERT INTO user_roles (id, user_id, role, active) SELECT lower(hex(randomblob(16))), id, 'admin', 1 FROM users WHERE email = 'email@exemplo.com';"
```

## Cloudflare Workers

- Configuração do Worker: `cloudflare.config.ts`.
- Adaptação do build: `@cloudflare/vite-plugin` em `vite.config.ts`.
- Entrypoint do servidor: `@tanstack/react-start/server-entry`.
- Preview local do Worker: `npm run build && npm run preview`.
- Validação do bundle sem publicar: `npm run build && npx cf deploy --dry-run --prebuilt`.
- Publicação: `npx cf auth login` e depois `npm run deploy`.
- Tipos do Worker: `npm run cf-typegen`.

## Deploy contínuo no GitHub Actions

O workflow `.github/workflows/ci.yml` valida todo push e pull request. Em pushes para `main` (branch padrão do repositório), o job `deploy` roda depois do job `validate` e:

1. aplica as migrações pendentes no D1 remoto;
2. gera o build do Worker;
3. publica com `cf deploy --prebuilt`.

### Secrets e variáveis do environment `production`

Em **Settings → Environments → production** (ou **Settings → Secrets and variables → Actions**, com o environment selecionado):

- Secret `CLOUDFLARE_API_TOKEN`: token de API com permissões de conta para **Workers Scripts: Edit** e **D1: Edit**. O template **Edit Cloudflare Workers** pode ser usado como base, acrescentando D1.
- Secret `CLOUDFLARE_ACCOUNT_ID`: ID da conta Cloudflare.
- Variable `CLOUDFLARE_D1_DATABASE_ID`: ID do banco `website`, retornado por `npx cf d1 create` ou listado por `npx cf d1 list`.

O token não deve ser gravado no repositório. O ID do D1 não é sensível e pode ficar como variable.

### Primeira configuração

```bash
npx cf auth login
npx cf d1 create website
npx cf d1 migrations apply <DATABASE_ID> --remote
```

Depois de cadastrar os secrets e o ID no environment `production`, faça merge na `main`. O job de deploy aplica as migrações futuras automaticamente.

Se o repositório for renomeado para `master`, atualize o filtro `branches` e a condição `github.ref` no workflow.

## Validação antes de commit

```bash
npm run lint
npm run typecheck
npm run build
npm audit
```

O GitHub Actions repete lint, verificação de tipos e build em cada push e pull request; o deploy só acontece em pushes para `main`.
