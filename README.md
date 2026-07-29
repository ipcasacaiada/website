# SITE IPCC

Portal institucional e Área de Membros da Igreja Presbiteriana de Casa Caiada.

Esta base foi recriada do zero e não depende do Lovable. O projeto anterior é somente uma referência visual; nenhum pacote, integração, banco ou mecanismo de publicação do Lovable faz parte desta aplicação.

## Stack

- Next.js com App Router, React e TypeScript
- Tailwind CSS
- Supabase próprio para PostgreSQL, autenticação, armazenamento e RLS
- Implantação recomendada inicialmente na Vercel

## Desenvolvimento local

1. Copie `.env.example` para `.env.local`.
2. Preencha a URL e a chave publicável do seu projeto Supabase.
3. Execute a migração `supabase/migrations/0000_initial_foundation.sql`.
4. Instale e inicie:

```bash
npm install
npm run dev
```

Sem as variáveis do Supabase, todo o site público funciona; login e cadastro informam claramente que o ambiente ainda não foi configurado.

Com o servidor iniciado, acesse [http://localhost:3000](http://localhost:3000).

## Ambientes

- Repositório GitHub: `arthurlma/site-ipcc` (privado).
- Supabase cloud: projeto `SITE IPCC`, região São Paulo, referência `lcduqohlroqzukfqwkiv`.
- Ambiente local do app: `.env.local`, ignorado pelo Git.
- Schema e configurações de autenticação: versionados na pasta `supabase/`.
- Senha do banco: armazenada no Chaves do macOS, nunca no repositório.

## Organização dos trabalhos

- `#0000`: fundação técnica independente, identidade visual, páginas públicas e contrato inicial do banco.
- Cada nova conversa/funcionalidade recebe um número crescente (`#0001`, `#0002`...).
- Branches seguem `feature/NNNN-descricao`.
- Commits começam por `#NNNN - descrição`.

Leia também [arquitetura](docs/architecture.md), [operação do projeto](docs/operations.md), [especificação do produto](docs/product-spec.md) e [auditoria do legado Lovable](docs/audit-lovable.md).
