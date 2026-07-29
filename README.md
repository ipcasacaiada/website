# SITE IPCC

Portal institucional e Área de Membros da Igreja Presbiteriana de Casa Caiada.

O frontend preserva o HTML, o CSS, os componentes e a identidade visual aprovados no protótipo do Lovable. A aplicação, porém, é independente: não usa pacote, integração, banco, hospedagem ou mecanismo de publicação do Lovable.

## Stack

- TanStack Start, React, TypeScript e Vite
- Tailwind CSS 4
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

Com o servidor iniciado, acesse [http://localhost:3000](http://localhost:3000).

## Ambientes

- Repositório GitHub: `arthurlma/site-ipcc` (privado).
- Supabase cloud: projeto `SITE IPCC`, região São Paulo, referência `lcduqohlroqzukfqwkiv`.
- Ambiente local do app: `.env.local`, ignorado pelo Git.
- Schema e configurações de autenticação: versionados na pasta `supabase/`.
- Senha do banco: armazenada no Chaves do macOS, nunca no repositório.

## Organização dos trabalhos

- `#0000`: fundação técnica independente e contrato inicial do banco.
- `#0001`: restauração fiel do frontend visual aprovado, sem dependências do Lovable.
- Cada nova conversa/funcionalidade recebe um número crescente (`#0001`, `#0002`...).
- Branches seguem `feature/NNNN-descricao`.
- Commits começam por `#NNNN - descrição`.

Leia também [arquitetura](docs/architecture.md), [operação do projeto](docs/operations.md), [especificação do produto](docs/product-spec.md), [auditoria do legado Lovable](docs/audit-lovable.md) e [baseline visual](docs/visual-baseline.md).
