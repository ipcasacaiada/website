# Arquitetura — fundação #0000 e frontend #0001

## Decisão

O projeto foi desacoplado integralmente do Lovable. O frontend aprovado foi recuperado como baseline visual, mas a infraestrutura, as dependências, o banco e a evolução do produto são controlados neste repositório.

## Camadas

- Site público: rotas e componentes React renderizados pelo TanStack Start, com Vite e suporte a SSR.
- Área autenticada: sessão em cookie HttpOnly, tokens armazenados como hash no D1 e permissões acumulativas por função.
- Dados: Cloudflare D1 (SQLite), com schema versionado em `migrations/`.
- Arquivos: Cloudflare R2 reservado para uploads futuros; nenhum upload está implementado nesta trilha.
- Operações: server functions do TanStack Start validam sessão e autorização antes de consultar ou alterar o D1.

## Segurança

- Perfis pessoais e papéis são tabelas separadas.
- Toda conta começa como `visitor` no cadastro e só entra após confirmar o e-mail.
- Senhas são protegidas com PBKDF2-SHA256 e salt individual.
- Tokens de sessão são aleatórios; o D1 guarda apenas o hash SHA-256.
- Tokens de confirmação de e-mail e recuperação de senha são de uso único, com expiração e armazenados apenas como hash.
- A recuperação de senha invalida todas as sessões existentes da conta.
- O cookie de sessão é HttpOnly, SameSite=Lax e Secure em HTTPS.
- O cliente não acessa o D1 diretamente; todas as operações passam por server functions.
- E-mails transacionais são enviados pelo Resend; a API key fica apenas no secret do Worker e o remetente fica versionado em `cloudflare.config.ts`.
- Permissões de oficiais e líderes serão acrescentadas por trilha e testadas com usuários reais de cada papel.
- Dados pastorais e diaconais sensíveis exigirão autorização específica por papel.
- Dependências transitivas vulneráveis são substituídas por versões corrigidas e o build é validado após a substituição.

## Escopo dos trabalhos concluídos

- `#0000`: Git, schema inicial, segurança-base e documentação operacional.
- `#0001`: HTML/CSS/componentes visuais recuperados, navegação pública, autenticação e remoção das dependências do Lovable.
- `#0002`: migração do Supabase para Cloudflare Workers e D1, autenticação própria e remoção do SDK Supabase.

Ainda não incluído: dashboard integralmente funcional, CMS, central de solicitações, notificações reais, mensagens em massa e painéis administrativos. Esses itens devem ser trabalhos numerados separados para permitir revisão de segurança e commits pequenos.
