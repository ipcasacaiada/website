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

Comandos usuais:

```bash
npx supabase link --project-ref lcduqohlroqzukfqwkiv
npx supabase config push
npx supabase db push --include-seed
```

As variáveis públicas ficam em `.env.local`, que é ignorado pelo Git. Chaves secretas e `service_role` nunca devem usar o prefixo `NEXT_PUBLIC_`.

## Validação antes de commit

```bash
npm run lint
npm run build
npm audit
```

O GitHub Actions repete lint e build em cada push e pull request.
