# Operação do projeto

## Desenvolvimento

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Site local: `http://localhost:3000`. O arquivo `.dev.vars` contém os secrets locais e é ignorado pelo Git.

Repositório GitHub: `https://github.com/arthurlma/site-ipcc`.

## Boletins dominicais

O deploy pelo GitHub Actions usa o bucket privado `ipcc-bulletins-private` por padrão. Confirme que o bucket existe na conta do Worker. Para publicar em contingência sem R2, defina a variável `BULLETINS_R2_ENABLED` como `false` no ambiente do job `deploy` e execute um novo build e deploy da `master`. Sem o vínculo, `/boletins` informa indisponibilidade temporária, o portal oculta o atalho de gestão e a API responde 503 sem consultar nem alterar as edições. Links de PDF respondem 404. O catálogo D1 e os objetos existentes ficam preservados.

Para reativar, use `true` e repita o processo. O vínculo é definido no build. Fora do Actions, o build local omite o vínculo salvo quando se executa `BULLETINS_R2_ENABLED=true npm run build`. Confira os vínculos previstos com `npx cf deploy --dry-run --prebuilt`. O ensaio não comprova a existência do bucket remoto.

O editor fica em `/dashboard/boletins` e a leitura pública em `/boletins`. A edição exige conta e perfil ativos, e-mail confirmado, papel global de administrador ou pastor, ou Comunicação com designação institucional ativa. A confirmação pelo aplicativo autenticador vale para a sessão atual.

No ambiente de testes, confira o Worker, o UUID do D1 ligado a `DB` e o bucket R2 privado ligado a `BULLETINS_BUCKET`. O banco usa as migrações `0004_editorial_mfa` e `0005_bulletins`. Gere uma chave exclusiva de 32 bytes para `EDITORIAL_MFA_ENCRYPTION_KEY` e guarde-a nos segredos do ambiente. A restauração dos fatores cadastrados depende da mesma chave. A restauração dos boletins requer o catálogo D1 e os arquivos correspondentes no R2.

Para o aceite, entre com uma conta fictícia autorizada, confirme o segundo fator, salve a data, o texto acessível e o PDF e abra **Conferir prévia**. O portal aceita até 32 páginas e 4 MiB e reconstrói o documento a partir das páginas renderizadas. Confira também a legibilidade e o texto alternativo. Publique, abra a edição numa sessão anônima e compare o download com a prévia. Após a retirada, o endereço anterior do PDF deve retornar 404. Uma tentativa de publicação com estado ou revisão superados deve retornar 409.

## Cloudflare D1

O job de deploy exige o UUID do D1 em `CLOUDFLARE_D1_DATABASE_ID`. O mesmo valor identifica o banco na aplicação de migrações e o vínculo `DB` no Worker compilado. Confira a correspondência com o painel antes de publicar. A validação do PR usa um UUID sintético sem acesso remoto. O desenvolvimento local sem essa variável usa o nome `website`.

- Banco: `website`, binding `DB` em `cloudflare.config.ts`.
- Schema: `migrations/0001_initial.sql`.
- Dados iniciais: `migrations/0002_seed.sql`.
- Confirmação de e-mail e recuperação de senha: `migrations/0003_auth_email.sql`.
- Sessões: tabela `sessions`; somente o hash SHA-256 do token é armazenado.
- Tokens de e-mail: tabela `auth_tokens`; também armazenados apenas como hash, com uso único e expiração.
- Senhas: PBKDF2-SHA256 com salt individual (210.000 iterações).
- Autenticação: server functions em `src/server/auth.ts`.

### Criar o banco e aplicar migrações

```bash
npx cf auth login
npx cf d1 create website
npx cf d1 migrations apply <DATABASE_ID> --local
npx cf d1 migrations apply <DATABASE_ID>
```

O `--local` usa o estado local em `.cloudflare/state`; sem ele, o comando altera o banco de produção. `<DATABASE_ID>` precisa ser o UUID do banco — nomes e bindings não são aceitos. Guarde o ID retornado por `cf d1 create` ou consulte com `npx cf d1 list`.

O `vite dev` não aplica migrações automaticamente: rode `--local` de novo após criar o banco ou adicionar migrações. Em produção, o GitHub Actions aplica as migrações pendentes antes de cada deploy na branch padrão; o comando remoto manual serve para a primeira configuração e para deploys manuais.

### Promover um usuário

Novas contas entram como `visitor`. Para conceder um papel, insira o registro em `user_roles` pelo D1:

```bash
npx cf d1 query <DATABASE_ID> --sql "INSERT INTO user_roles (id, user_id, role, active) SELECT lower(hex(randomblob(16))), id, 'admin', 1 FROM users WHERE email = 'email@exemplo.com';"
```

## Resend

O envio de e-mails usa a API HTTP do Resend, sem SDK. A API key fica como secret do Worker (`RESEND_API_KEY`) e o remetente fica versionado em `cloudflare.config.ts` (`EMAIL_FROM`).

- Crie uma API key em [resend.com/api-keys](https://resend.com/api-keys).
- Verifique um domínio em [resend.com/domains](https://resend.com/domains) e use um endereço desse domínio em `EMAIL_FROM`.
- Para testes locais, `onboarding@resend.dev` só entrega para o e-mail da própria conta Resend.
- O plano gratuito permite 100 e-mails por dia e 3.000 por mês; os fluxos têm intervalo mínimo de 60 segundos por conta.

### Configuração local

```bash
cp .dev.vars.example .dev.vars
```

```dotenv
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxx
# Opcional: sobrescreve o remetente definido em cloudflare.config.ts.
# EMAIL_FROM="IP Casa Caiada <nao-responda@seudominio.com>"
```

O `vite dev` carrega esses valores no binding `env` do Worker.

### Configuração no Worker (produção)

No dashboard da Cloudflare, em **Workers & Pages → ipcasacaiada → Settings → Variables and Secrets**, adicione apenas:

- Secret `RESEND_API_KEY` com a API key do Resend.

O remetente `EMAIL_FROM` fica versionado em `cloudflare.config.ts`, com o valor `IP Casa Caiada <nao-responda@mail.ipcasacaiada.org.br>`. A API key fica somente na Cloudflare, não no GitHub. O deploy preserva secrets existentes no Worker quando eles não são enviados por um arquivo de secrets.

## Cloudflare Workers

- Configuração do Worker: `cloudflare.config.ts`.
- Adaptação do build: `@cloudflare/vite-plugin` em `vite.config.ts`.
- Entrypoint do servidor: `@tanstack/react-start/server-entry`.
- Preview local do Worker: `npm run build && npm run preview`.
- Validação do bundle sem publicar: `npm run build && npx cf deploy --dry-run --prebuilt`.
- Publicação: `npx cf auth login` e depois `npm run deploy`.
- Tipos do Worker: `npm run cf-typegen`.

## Deploy contínuo no GitHub Actions

O workflow `.github/workflows/ci.yml` valida todo push, pull request e entrada na merge queue. Em pushes para a branch padrão do repositório (`master`), o job `deploy` roda depois do job `validate` e:

1. aplica as migrações pendentes no D1 remoto;
2. gera o build do Worker;
3. publica com `cf deploy --prebuilt`.

Os secrets do Resend não passam pelo GitHub Actions: eles já estão configurados no Worker e são preservados no deploy.

Para disparar um deploy manualmente, abra **Actions → CI → Run workflow**, escolha a branch e confirme. O job `validate` roda antes e o `deploy` publica a branch selecionada no environment `production`.

### Secrets e variáveis do environment `production`

Em **Settings → Environments → production** (ou **Settings → Secrets and variables → Actions**, com o environment selecionado):

- Secret `CLOUDFLARE_API_TOKEN`: token de API com permissões de conta para **Workers Scripts: Edit** e **D1: Edit**. O template **Edit Cloudflare Workers** pode ser usado como base, acrescentando D1.
- Secret `CLOUDFLARE_ACCOUNT_ID`: ID da conta Cloudflare.
- Variable `CLOUDFLARE_D1_DATABASE_ID`: ID do banco `website`, retornado por `npx cf d1 create` ou listado por `npx cf d1 list`.

O token não deve ser gravado no repositório. O ID do D1 não é sensível e pode ficar como variable. `RESEND_API_KEY` fica no Worker, configurada pelo dashboard; `EMAIL_FROM` fica em `cloudflare.config.ts`.

### Primeira configuração

```bash
npx cf auth login
npx cf d1 create website
npx cf d1 migrations apply <DATABASE_ID>
npm run deploy
```

Antes do primeiro deploy, cadastre `RESEND_API_KEY` no dashboard do Worker. O `EMAIL_FROM` já está versionado em `cloudflare.config.ts`. Depois, cadastre os secrets e a variable do GitHub no environment `production` e faça merge na `master`. O job de deploy aplica as migrações futuras automaticamente.

A condição do job `deploy` usa `github.event.repository.default_branch`, então continua válida se a branch padrão for renomeada.

## Validação antes de commit

```bash
npm run lint
npm run typecheck
npm run build
npm audit
```

O GitHub Actions repete lint, verificação de tipos e build em cada push e pull request; o deploy acontece em pushes para a branch padrão ou por execução manual (`workflow_dispatch`).
