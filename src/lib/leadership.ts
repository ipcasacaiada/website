export interface LeaderProfile {
  id: string;
  name: string;
  role: string;
  bio: string;
  since?: string;
  photoUrl?: string;
  photoAlt?: string;
}

export interface LeadershipGroup {
  id: "pastor" | "presbiteros" | "diaconos";
  navLabel: string;
  title: string;
  subtitle: string;
  contactLabel: string;
  cardContactLabel: string;
  leaders: readonly LeaderProfile[];
}

export const LEADERSHIP_SOURCE_URL = "https://ipcasacaiada.org.br/pastores-presbiteros-e-diaconos/";

export const LEADERSHIP_GROUPS: readonly LeadershipGroup[] = [
  {
    id: "pastor",
    navLabel: "Pastores",
    title: "Pastores",
    subtitle:
      "Ministério da Palavra, pastoreio e aconselhamento na Igreja Presbiteriana de Casa Caiada.",
    contactLabel: "Contato para assuntos pastorais",
    cardContactLabel: "Contato pastoral",
    leaders: [
      {
        id: "ronaldo-vasconcelos",
        name: "Rev. Ronaldo Barboza de Vasconcelos",
        role: "Pastor efetivo",
        since: "Pastor desde 2015",
        bio: "Formado em Teologia pelo Seminário Teológico Rev. José Manoel da Conceição e pela Universidade Presbiteriana Mackenzie, mestrando (MDiv) em Novo Testamento pelo CPAJ. Atuou na plantação da IPB em Santa Maria (RS) e como pastor auxiliar da Igreja Presbiteriana Paulistana. Casado com Hendrika e pai de João Gabriel, Samantha Elizabeth e Chloe Helena.",
      },
      {
        id: "rodrigo-buarque",
        name: "Rev. Rodrigo Buarque dos Anjos",
        role: "Pastor auxiliar",
        since: "Ordenado na IPCC em 2015",
        bio: "Casado com Viviane e pai de Bento. Formado em Teologia e pós-graduado em Aconselhamento Cristão pelo Seminário Presbiteriano do Norte (SPN), mestrando em Aconselhamento Bíblico pelo Centro de Pós-Graduação Andrew Jumper (CPAJ).",
      },
      {
        id: "daniel-lyra",
        name: "Rev. Daniel Lyra",
        role: "Pastor auxiliar",
        since: "Ordenado em 2007",
        bio: "Bacharel pelo SPN, casado com Rosangela Lyra e pai de Manoel e Cecília. Mestrando em Ministério Pastoral pelo Betel Brasileiro. Foi pastor auxiliar da IPCC (2007–2012) e pastor efetivo da IP de Fernando de Noronha (2013–2020), retornando em 2021 com foco em plantação de congregação.",
      },
      {
        id: "gustavo-cruz",
        name: "Rev. Gustavo Cruz",
        role: "Pastor auxiliar",
        since: "Ordenado em 2011",
        bio: "Bacharel em Teologia pelo SPN. Serviu no sertão pernambucano, na IPCC (2011–2016) e como pastor auxiliar nas Igrejas Presbiterianas da Madalena (2017–2018) e Pedras Vivas (2019–2020), retornando à IPCC em 2021.",
      },
      {
        id: "helton-bruno",
        name: "Rev. Helton Bruno",
        role: "Pastor · Congregação em João Alfredo",
        since: "Bacharel pelo SPN desde 2015",
        bio: "Serviu como pastor auxiliar na Igreja Presbiteriana em Engenho do Meio. Casado com Nathalia Celina e pai das gêmeas Rute e Catarina. Atua no pastoreio da congregação em João Alfredo.",
      },
      {
        id: "daniel-martins",
        name: "Rev. Daniel Martins",
        role: "Pastor auxiliar",
        since: "Ordenado em 2013",
        bio: "Bacharel em Teologia pelo SPN, mestre em Ministérios pelo Instituto Bíblico Palavra da Vida e formado pela UFPE. Capelão do Colégio Presbiteriano Agnes Erskine e dedicado à plantação de igreja na Região Metropolitana do Recife. Casado com Joyce, pai de Júlia e Luiza.",
      },
    ],
  },
  {
    id: "presbiteros",
    navLabel: "Presbíteros",
    title: "Presbíteros",
    subtitle: "Conselho responsável pelo governo espiritual, ensino e cuidado do rebanho.",
    contactLabel: "Contato para assuntos do Conselho",
    cardContactLabel: "Contato com o Conselho",
    leaders: [
      {
        id: "andre-lyra",
        name: "André Ricardo de Lima Lyra",
        role: "Presbítero · Conselho",
        since: "Eleito em 2007",
        bio: "Casado com Rita e pai de Malu, Levi e Cadu. Analista de sistemas e empresário. Atua na liderança do Ministério de Música, como professor da EDV e líder de pequeno grupo de jovens casais.",
      },
      {
        id: "ely-samuel-aguiar",
        name: "Ely Samuel Aguiar",
        role: "Presbítero · Conselho",
        since: "Eleito em 2017",
        bio: "Casado com Cássia e pai de Izac. Servidor público. Atua como professor da EDV e líder do Ministério de Música.",
      },
      {
        id: "guilherme-correa-novaes",
        name: "Guilherme Corrêa Novaes",
        role: "Presbítero · Conselho",
        since: "Eleito em 2019",
        bio: "Casado com Débora e pai de Lucas e Davi. Administrador. Atua como tesoureiro da igreja.",
      },
      {
        id: "kalikoko-epalanga",
        name: "Kalikoko Hugo Sicato Epalanga",
        role: "Presbítero · Conselho",
        since: "Eleito em 2009",
        bio: "Casado com Anne Krishna, pai de Kaio Guilherme e Ana Katherine. Engenheiro eletricista. Professor da EDV, conselheiro do Ministério de Intercessão e coordenador de Pequeno Grupo.",
      },
      {
        id: "lucas-saldanha-alves",
        name: "Lucas Fernandes Saldanha Alves",
        role: "Presbítero · Conselho",
        since: "Eleito em 2019",
        bio: "Casado com Isabel (Bel) e pai de Laura. Engenheiro civil e empresário. Líder do Ministério Portas Abertas e professor da EDV.",
      },
      {
        id: "paulo-victor-sales",
        name: "Paulo Victor Sales",
        role: "Presbítero · Conselho",
        since: "Eleito em 2022",
        bio: "Casado com Cíntia, pai de Theo e Lana. Administrador e consultor de negócios. Atua no MiCria e como professor na sala de fundamentos.",
      },
      {
        id: "sergio-paulo-lyra",
        name: "Sérgio Paulo de Lima Lyra (Serginho)",
        role: "Presbítero · Conselho",
        since: "Eleito em 2019",
        bio: "Casado com Celinha e pai de Samuel e Melissa. Arquiteto e empresário. Atua na liderança do Ministério Comigo, como professor da EDV e líder de pequeno grupo de jovens casais.",
      },
      {
        id: "wellington-oliveira",
        name: "Wellington Oliveira",
        role: "Presbítero · Conselho",
        since: "Desde 2017",
        bio: "Casado com Gilvanira, pai de Maria Clara e João Pedro. Atua na liderança do ministério GPS Missões e como professor da EDV.",
      },
    ],
  },
  {
    id: "diaconos",
    navLabel: "Diáconos",
    title: "Diáconos",
    subtitle:
      "Junta Diaconal dedicada à misericórdia, assistência e zelo pela ordem do culto e do templo.",
    contactLabel: "Contato para assuntos da Junta Diaconal",
    cardContactLabel: "Contato com a Junta Diaconal",
    leaders: [
      {
        id: "arthur-garnier",
        name: "Arthur Garnier",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2017",
        bio: "Casado com Mariana Leitão, arquiteto e empresário.",
      },
      {
        id: "artur-cunha",
        name: "Artur Cunha",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2021",
        bio: "Casado com Maria de Deus, pai de Arthur e Daniel. Servidor aposentado, membro da IPCC desde 1999. Atua no grupo de manutenção da igreja.",
      },
      {
        id: "elias-aguiar-jr",
        name: "Elias Aguiar Jr",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2021",
        bio: "Casado com Anne Karoline e pai de Daniel e Davi. Bombeiro Militar de Pernambuco, membro da IPCC desde 2015. Serve no ministério de música.",
      },
      {
        id: "emmanuel-teixeira",
        name: "Emmanuel Teixeira",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2022",
        bio: "Casado com Taciana Sales. Formado em Ciência da Computação. Serve no ministério Vem Jogar com crianças carentes.",
      },
      {
        id: "eraldo-barbosa-filho",
        name: "Eraldo Barbosa Santos Filho",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2004",
        bio: "Casado com Emília, pai de Afonso e Victor. Administrador de Empresas e serventuário do TCE-PE. Atua na liderança do Ministério Construtores de Casamento.",
      },
      {
        id: "esdras-lucio",
        name: "Esdras Lúcio",
        role: "Diácono · Junta Diaconal",
        bio: "Casado com Cláudia Verônica, pai de Giovanna e Guilherme.",
      },
      {
        id: "guilherme-viana",
        name: "Guilherme Viana",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2019",
        bio: "Casado com Ana Karolina, pai de Davi, Maria Tereza e João Guilherme. Professor de História e militar aposentado, membro da IPCC desde 2017.",
      },
      {
        id: "humberto-lima",
        name: "Humberto Lima",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2017",
        bio: "Casado com Gilvaneide, pai de Vinícius e Victoria. Professor do SENAI, membro da IPCC desde 2010. Atua no grupo de manutenção da IPCC.",
      },
      {
        id: "luiz-patricio-jr",
        name: "Luiz Patrício Jr",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2021",
        bio: "Casado com Kaennedy, pai de Vinicius. Membro da IPCC desde 2015.",
      },
      {
        id: "marcio-muniz",
        name: "Márcio Muniz",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2021",
        bio: "Casado com Karolina, pai de Mariana e Mel e tio de Paola. Professor, membro da IPCC desde 2015. Colabora no MiCria, estacionamento e equipe de eventos.",
      },
      {
        id: "romulo-gurgel",
        name: "Rômulo Gurgel",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2021",
        bio: "Casado com Giovanna, professor de Física, membro da IPCC desde 2010. Auxilia no ensino da Escola de Desenvolvimento da Vida (EDV).",
      },
      {
        id: "sergio-ricardo-lima",
        name: "Sérgio Ricardo Ferreira de Lima",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2015",
        bio: "Casado com Janecleide, pai de Erick e Heloisa. Empresário.",
      },
      {
        id: "thiago-cesar",
        name: "Thiago César",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2021",
        bio: "Serve à igreja na Junta Diaconal desde 2021.",
      },
      {
        id: "vanildo-leitao",
        name: "Vanildo Leitão Alves da Silva",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2007",
        bio: "Casado com Hadlai, pai de Camila e Mariana. Empresário, membro da IPCC desde 1992. Um dos líderes do ministério Construtores de Casamento.",
      },
      {
        id: "wladmir-leitao",
        name: "Wladmir Leitão Alves da Silva",
        role: "Diácono · Junta Diaconal",
        since: "Eleito em 2017",
        bio: "Casado com Soely, pai de Sara e Julia. Empresário.",
      },
      {
        id: "helio-rego-filho",
        name: "Hélio de Albuquerque Rego Filho",
        role: "Diácono Emérito · Junta Diaconal",
        since: "Desde 1987 · Emérito em 2017",
        bio: "Casado com Elizabeth e pai de Daniele e Augusto. Administrador de Empresas, diácono desde a fundação da IPCC em 1987, recebeu o título de emerência em 2017.",
      },
    ],
  },
];

export function leaderInitials(name: string): string {
  const cleaned = name
    .replace(/\([^)]*\)/g, " ")
    .replace(/^(?:Rev\.|Pr\.|Pb\.|Dc\.)\s*/i, "")
    .trim();
  const parts = cleaned
    .split(/\s+/)
    .filter((part) => part.length > 0 && !/^(?:de|da|do|das|dos|e|jr|filho)$/i.test(part));
  if (parts.length === 0) return "IP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
