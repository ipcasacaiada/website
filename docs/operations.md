# Operação do projeto

## Desenvolvimento

```bash
npm install
npm run dev
```

Site local: `http://localhost:3000`.

Repositório GitHub: `https://github.com/arthurlma/site-ipcc`.

## Supabase

- Organização: `IP Casa Caiada`
- Projeto: `SITE IPCC`
- Referência: `lcduqohlroqzukfqwkiv`
- Região: South America, São Paulo (`sa-east-1`)
- Migrações: `supabase/migrations/`
- Configuração de autenticação: `supabase/config.toml`
- Dados iniciais não sensíveis: `supabase/seed.sql`

### Confirmação de e-mail

A confirmação de e-mail está temporariamente desabilitada no ambiente de desenvolvimento enquanto o provedor SMTP transacional não estiver configurado. Antes da publicação, configure o SMTP, reative `auth.email.enable_confirmations` e valide cadastro, entrega, confirmação e recuperação de senha.

Comandos usuais:

```bash
npx supabase link --project-ref lcduqohlroqzukfqwkiv
npx supabase config push
npx supabase db push --include-seed
```

As variáveis públicas do Vite ficam em `.env.local`, que é ignorado pelo Git, e usam o prefixo `VITE_`. Chaves secretas e `service_role` nunca devem usar esse prefixo nem ser disponibilizadas ao frontend.

## Validação antes de commit

```bash
npm run lint
npm run typecheck
npm run build
npm audit
```

O GitHub Actions repete lint, verificação de tipos e build em cada push e pull request.
