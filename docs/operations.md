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

## Validação antes de commit

```bash
npm run lint
npm run typecheck
npm run build
npm audit
```

O GitHub Actions repete lint, verificação de tipos e build em cada push e pull request.
