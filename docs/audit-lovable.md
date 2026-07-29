# Auditoria do projeto Lovable

## Recuperado no #0001

- HTML/CSS e componentes React do frontend aprovado.
- Direção visual sóbria e acolhedora, incluindo paleta, tipografia, espaçamento e responsividade.
- Brasão em SVG como componente local.
- Rotas, hierarquia e conteúdo visual das páginas públicas e telas internas existentes.

## Não transportado

- Pacotes e configuração `@lovable.dev`.
- Backend e migrações existentes.
- Banco, dados e migrações antigas do protótipo.
- Botões com `alert()`, links `#` e dashboards placeholder.
- Políticas de acesso incompatíveis com a separação de dados sensíveis.

## Problemas encontrados no legado

- Dashboard, notificações, solicitações e respostas eram majoritariamente simulados.
- Migrações possuíam dois modelos incompatíveis de papéis.
- Regras permitiam leitura excessiva de perfis e papéis.
- O frontend concedia acesso amplo ao admin, inclusive em áreas que deveriam ser reservadas.
- Conteúdos, endereço, mapa, canais sociais e dados de contribuição incluíam placeholders.

O código visual foi recuperado de um objeto Git histórico e passou a ser versionado neste repositório no trabalho `#0001`. A origem e os limites dessa recuperação estão descritos em `docs/visual-baseline.md`.
