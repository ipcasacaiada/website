# Arquitetura — #0000

## Decisão

O projeto foi desacoplado integralmente do Lovable. A identidade visual é preservada como direção de design, mas a aplicação é uma base nova.

## Camadas

- Site público: componentes renderizados pelo Next.js para acessibilidade e SEO.
- Área autenticada: sessão do Supabase, painel único e permissões acumulativas por função.
- Dados: PostgreSQL do Supabase com RLS negando acesso por padrão.
- Arquivos: Storage privado para dados internos; conteúdo público terá buckets próprios.
- Operações: Server Actions/Route Handlers validarão regras críticas no servidor.

## Segurança

- Perfis pessoais e papéis são tabelas separadas.
- Toda conta começa como `visitor` por trigger do banco.
- O navegador nunca recebe chave `service_role`.
- Políticas iniciais liberam apenas dados públicos e dados do próprio usuário.
- Permissões de oficiais e líderes serão acrescentadas por trilha e testadas com usuários reais de cada papel.
- Dados pastorais e diaconais sensíveis não compartilharão a mesma política de leitura.
- Dependências transitivas vulneráveis são substituídas por versões corrigidas e o build é validado após a substituição.

## Escopo do #0000

Incluído: sistema visual, navegação pública, páginas essenciais, formulário de autenticação, schema inicial e documentação.

Não incluído: dashboard funcional, CMS, central de solicitações, notificações reais, mensagens em massa e painéis administrativos. Esses itens devem ser trabalhos numerados separados para permitir revisão de segurança e commits pequenos.
