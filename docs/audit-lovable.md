# Auditoria do projeto Lovable

## Aproveitado

- Direção visual sóbria e acolhedora.
- Paleta com azul-marinho, areia, bronze, verde suave e fundo claro.
- Brasão em SVG, recriado como componente local.
- Hierarquia e intenção das páginas públicas.

## Não transportado

- Pacotes e configuração `@lovable.dev`.
- Backend e migrações existentes.
- Dados mockados que aparentavam funcionalidades reais.
- Botões com `alert()`, links `#` e dashboards placeholder.
- Políticas de acesso incompatíveis com a separação de dados sensíveis.

## Problemas encontrados no legado

- Dashboard, notificações, solicitações e respostas eram majoritariamente simulados.
- Migrações possuíam dois modelos incompatíveis de papéis.
- Regras permitiam leitura excessiva de perfis e papéis.
- O frontend concedia acesso amplo ao admin, inclusive em áreas que deveriam ser reservadas.
- Conteúdos, endereço, mapa, canais sociais e dados de contribuição incluíam placeholders.

O código antigo foi preservado temporariamente fora do repositório apenas para conferência visual durante o trabalho `#0000`.
