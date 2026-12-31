# Arquitetura

## Decisão

O projeto foi simplificado para uma SPA em Vue 3 com DaisyUI e uma API pequena em Hono no
Cloudflare Workers. Não há SSR, framework de rotas por arquivos, componentes shadcn nem camadas
extras: cada página é um componente Vue legível e cada fluxo é uma rota HTTP simples.

## Camadas

- Frontend (`src/client/`): Vue 3 + Vue Router + Tailwind/DaisyUI. Páginas públicas são estáticas;
  a área autenticada conversa com a API via `fetch`.
- API (`src/server/`): Hono com rotas REST em `/api/*`, validação direta e sessão em cookie
  HttpOnly.
- Banco (`migrations/0001_initial.sql`): D1 com cinco tabelas simples:
  - `users`: conta, perfil e papel em uma única tabela;
  - `sessions`: hashes de token de sessão;
  - `auth_tokens`: confirmação de e-mail e recuperação de senha;
  - `requests`: solicitações abertas pelos usuários;
  - `request_messages`: respostas e observações internas.
- Arquivos (`UPLOADS`): Cloudflare R2, reservado para uploads futuros.
- Conteúdo público (agenda, boletins, ministérios, missões etc.) vive no próprio frontend, sem CMS
  ou tabelas de conteúdo nesta etapa.

## Ambientes

- Staging: branch `master`, Worker `ipcasacaiada-staging`, D1 `website-staging`, R2 `ipcasacaiada-staging`.
- Produção: branch `production`, Worker `ipcasacaiada`, D1 `website`, R2 `ipcasacaiada`.
- O `cloudflare.config.ts` seleciona o ambiente pelo `mode` do build (`staging` ou `production`).
- Os ambientes compartilham a conta Cloudflare, mas não compartilham Worker, banco, bucket, secrets do
  Resend nem token de deploy.

## Segurança

- Toda conta nasce como `visitor` e só entra após confirmar o e-mail.
- Senhas usam PBKDF2-SHA256 com salt individual.
- Tokens de sessão, confirmação de e-mail e recuperação de senha são aleatórios e armazenados
  apenas como hash SHA-256; tokens de e-mail são de uso único e expiram.
- A recuperação de senha invalida todas as sessões existentes.
- O cookie de sessão é HttpOnly, SameSite=Lax e Secure em HTTPS.
- O cliente nunca acessa o D1; todas as operações passam pela API.
- E-mails transacionais usam o Resend; a API key fica apenas no secret do Worker.

## Escopo atual

- Site público com as páginas institucionais.
- Cadastro, confirmação de e-mail, login, recuperação e redefinição de senha.
- Portal com dados do usuário e central de solicitações (abrir, acompanhar, responder,
  observação interna e mudança de status para liderança).
