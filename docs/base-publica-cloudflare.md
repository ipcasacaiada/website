# Base pública do site da igreja no DEV

A primeira entrega atualiza o que os visitantes veem no Worker `ipcasacaiada`. A referência de apresentação é o portal em QA de `arthurlma/site-ipcc` e sua branch `qa` em `e6045789`. O endereço de desenvolvimento é [ipcasacaiada.ti-bd2.workers.dev](https://ipcasacaiada.ti-bd2.workers.dev/). Na execução da `master` em `132d3a4`, o deploy registrou esse endereço e o binding `DB` com o nome `website`. O GitHub chama o ambiente dessa esteira de `production`. [Execução de referência](https://github.com/ipcasacaiada/website/actions/runs/48773528375)

## O que verificar

1. Na Home, confira a marca oficial no cabeçalho e no rodapé. Em janela estreita, abra **Menu** com Enter, escolha **Devocionais** e volte. A biblioteca e os artigos publicados devem abrir sem login. Na ausência de publicações, a página informa que o catálogo está vazio.
2. Compare os horários da Home, Agenda, Escola de Vida e FAQ. O D1 começa com culto às 9h, Escola Dominical às 10h50, culto às 18h no domingo e oração e estudo às 20h na quarta. No calendário é possível mudar de mês, escolher o dia e abrir um evento publicado. Retirar a publicação remove o detalhe público.
3. Em Liderança, confira os cartões por equipe. Em Pequenos Grupos, confira a lista na própria página e o estado vazio. Em Contato, teste endereço, telefone e e-mail. Os links por equipe abrem uma mensagem à Secretaria com o assunto correspondente.
4. Confira Nossa Igreja, Congregações, Ministérios, Missões e Doações. A página sinaliza quando o conteúdo ainda aguarda publicação. Use a Secretaria para confirmar dados bancários. O favorito antigo de Serviços de Membros leva ao portal.
5. Faça o teste em sessão anônima antes de entrar no portal. As mudanças de apresentação no login preservam a autenticação própria do Worker. Use somente dados fictícios nos ensaios.

O comando `npm run build` prepara o Worker para `npm run test:public`. A suíte usa bancos locais descartáveis. Confere leituras públicas, horários, versão publicada de um devocional, retirada e isolamento de rascunhos e dados privados.

## Dados e integração com as próximas entregas

- **Agenda e Escola de Vida.** A migração `0009_public_agenda.sql` cria duas tabelas de publicação. Os identificadores dos quatro horários vêm do portal de referência. Ocorrências começam vazias. O editor da Agenda e o CMS de turmas, avisos e materiais da Escola precisam do porte de suas operações de escrita.
- **Home e Nossa Igreja.** A base usa o D1 local ao Worker. O mural e os destaques da Home leem itens públicos vigentes em `content_items`. A indicação manual de transmissão usa um identificador de vídeo do YouTube. A edição no CMS e a detecção automática de transmissão continuam na transição.
- **Devocionais.** A migração `0006_devotionals.sql` é idêntica à do PR #11. O catálogo começa vazio. O QA de referência exibe artigos fictícios exclusivos daquele ambiente. Ao integrar o editor, conservar o snapshot público, o 404 após retirada e a proteção de cache da página e da API. [PR #11](https://github.com/ipcasacaiada/website/pull/11)
- **Boletins.** O visitante encontra uma orientação de indisponibilidade enquanto a publicação de arquivos aguarda integração. A entrega de PDFs e o editor dependem da migração, do MFA e do R2 privado preparados no PR #10. Confirmar o bucket de testes e testar publicação, download e retirada antes de habilitar. [PR #10](https://github.com/ipcasacaiada/website/pull/10)
- **Portal.** As operações de Gabinete e Recadastramento seguem nas suas próprias revisões. O encaminhamento protocolado por tipo depende de uma Central que efetivamente grave no D1. Até lá, o contato público usa os canais da Secretaria. [PR do Gabinete](https://github.com/ipcasacaiada/website/pull/12) · [PR do Recadastramento](https://github.com/ipcasacaiada/website/pull/13)

Após aprovação e merge pela fila da `master`, conferir o SHA do deploy e repetir o roteiro no Worker hospedado. As tabelas novas usam somente conteúdo público inicial. Antes da aplicação compartilhada, confirmar o destino do D1, o isolamento de dados e o ponto de recuperação. A validação de DEV antecede a decisão sobre o domínio da igreja.
