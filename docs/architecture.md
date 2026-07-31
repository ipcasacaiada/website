# Arquitetura — fundação #0000 e frontend #0001

## Decisão

O projeto foi desacoplado integralmente do Lovable. O frontend aprovado foi recuperado como baseline visual, mas a infraestrutura, as dependências, o banco e a evolução do produto são controlados neste repositório.

## Camadas

- Site público: rotas e componentes React renderizados pelo TanStack Start, com Vite e suporte a SSR.
- Área autenticada: sessão do Supabase, painel único e permissões acumulativas por função.
- Dados: PostgreSQL do Supabase com RLS negando acesso por padrão.
- Arquivos: Storage privado para dados internos; conteúdo público terá buckets próprios.
- Operações: funções de servidor e regras do Supabase validarão as operações críticas fora do navegador.

## Segurança

- Perfis pessoais e papéis são tabelas separadas.
- Toda conta começa como `visitor` por trigger do banco.
- O navegador nunca recebe chave `service_role`.
- Políticas iniciais liberam apenas dados públicos e dados do próprio usuário.
- Permissões de oficiais e líderes serão acrescentadas por trilha e testadas com usuários reais de cada papel.
- Dados pastorais e diaconais sensíveis não compartilharão a mesma política de leitura.
- Dependências transitivas vulneráveis são substituídas por versões corrigidas e o build é validado após a substituição.

## Escopo dos trabalhos concluídos

- `#0000`: Git, Supabase, schema inicial, segurança-base e documentação operacional.
- `#0001`: HTML/CSS/componentes visuais recuperados, navegação pública, autenticação conectada ao Supabase próprio e remoção das dependências do Lovable.

Ainda não incluído: dashboard integralmente funcional, CMS, central de solicitações, notificações reais, mensagens em massa e painéis administrativos. Esses itens devem ser trabalhos numerados separados para permitir revisão de segurança e commits pequenos.
