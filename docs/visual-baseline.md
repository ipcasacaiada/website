# Baseline visual — #0001

## Objetivo

Preservar com fidelidade o visual aprovado no protótipo do Lovable, incluindo estrutura HTML, CSS, componentes, tipografia, cores, espaçamento e comportamento responsivo, sem manter dependência operacional da plataforma.

## Proveniência

O frontend foi recuperado do objeto Git histórico `c3174b65e96873b65efaaea813d13b5607d1336c`, encontrado no repositório original. Esse identificador registra apenas a origem do material e não representa a branch ativa do projeto.

Foram recuperados:

- diretório `src/` do frontend;
- configuração visual e de componentes;
- estilos, rotas e assets locais necessários para reproduzir o design.

Foram deliberadamente excluídos:

- arquivos `.env` antigos;
- pasta e configuração `.lovable`;
- dependência proprietária `@lovable.dev/vite-tanstack-config`;
- banco, migrações e dados do protótipo;
- qualquer credencial ou vínculo de implantação com o Lovable.

## Stack independente

- TanStack Start e React;
- Vite com configuração aberta mantida no repositório;
- Tailwind CSS 4;
- Supabase próprio para autenticação, banco e armazenamento.

## Regra para trabalhos futuros

O visual deste frontend é o baseline aprovado. Mudanças funcionais podem substituir a lógica e os dados simulados, mas alterações perceptíveis de layout, identidade, tipografia, cores ou responsividade devem ser tratadas como decisão explícita do produto.

## Verificação do #0001

- home conferida em desktop;
- home e menu conferidos em viewport móvel de 390 × 844;
- tela de login conferida visualmente;
- login testado contra o Supabase próprio;
- build SSR, lint e TypeScript validados localmente.
