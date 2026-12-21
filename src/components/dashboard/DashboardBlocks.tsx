import { useAuth } from "@/contexts/AuthContext";
import { RecadastroNotices } from "@/features/adult-recadastro/RecadastroNotices";
import { OfficeNotices } from "@/features/pastoral-office/OfficeNotices";
import { usePermissions } from "@/hooks/usePermissions";
import { useProfile } from "@/hooks/use-profile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import {
  Users,
  Settings,
  Megaphone,
  UsersRound,
  Church,
  HeartHandshake,
  ClipboardList,
  UserPlus,
  PlusCircle,
  Clock,
  ExternalLink,
  ChevronRight,
  Bell,
  BookOpen,
  Calendar,
  FileText,
  HelpCircle,
  MessageSquare,
  Heart,
  User,
  LayoutDashboard,
  BarChart3,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardHeader() {
  const { data: profile } = useProfile();
  const { roles } = usePermissions();

  const welcomeName = profile?.full_name || "Bem-vindo";

  return (
    <div className="mb-8">
      <p className="font-serif text-xs uppercase tracking-[0.3em] text-accent">Portal IPCC</p>
      <h1 className="mt-2 font-serif text-3xl font-bold text-foreground md:text-4xl">
        {welcomeName === "Bem-vindo" ? welcomeName : `Bem-vindo, ${welcomeName}`}
      </h1>
      <div className="mt-4 flex flex-wrap gap-2">
        {roles.map((role) => (
          <Badge key={role} variant="secondary" className="capitalize">
            {role.replace("_", " ")}
          </Badge>
        ))}
      </div>
    </div>
  );
}

export function DashboardTopArea() {
  const { roles } = usePermissions();

  return (
    <div className="grid gap-6 lg:grid-cols-3 mb-10">
      {/* Notificações Recentes */}
      <Card className="border-accent/10 shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
            <Bell className="h-4 w-4 text-accent" />
            Notificações
          </CardTitle>
          <Link
            to="/dashboard/avisos"
            className="text-[10px] text-accent hover:underline uppercase font-bold tracking-widest"
          >
            Ver Todas
          </Link>
        </CardHeader>
        <CardContent className="space-y-4">
          <RecadastroNotices compact />
          <OfficeNotices compact />
          <NotificationItem
            title="Reunião de Líderes"
            type="Urgente"
            date="Hoje"
            id="reuniao-lideres"
            category="aviso"
          />
          <NotificationItem
            title="Nova Solicitação de Vínculo"
            type="Pendente"
            date="Ontem"
            id="novo-membro"
            category="solicitacao"
          />
          <NotificationItem
            title="Necessidade Diaconal"
            type="Atenção"
            date="Há 2 horas"
            id="diaconia-cesta"
            category="diaconia"
          />
          <NotificationItem
            title="Agendamento de Visita"
            type="Atenção"
            date="Há 4 horas"
            id="visita-pastoral"
            category="pastoral"
          />
        </CardContent>
      </Card>

      {/* Pendências por Categoria */}
      <Card className="border-accent/10 shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-accent" />
            Pendências
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3">
          <CounterItem label="Pastorais" count={2} color="bg-red-50 text-red-600" type="pastoral" />
          <CounterItem label="Membros" count={5} color="bg-blue-50 text-blue-600" type="vínculo" />
          <CounterItem
            label="Diaconais"
            count={1}
            color="bg-orange-50 text-orange-600"
            type="diaconia"
          />
          <CounterItem
            label="PG/Min"
            count={3}
            color="bg-green-50 text-green-600"
            type="Pequeno Grupo"
          />
        </CardContent>
      </Card>

      {/* Atalhos Rápidos */}
      <Card className="border-accent/10 shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-accent" />
            Atalhos
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2">
          <ShortcutButton
            label="Nova Solicitação"
            to="/dashboard/solicitacoes/nova"
            icon={PlusCircle}
          />
          <ShortcutButton label="Gabinete pastoral" to="/dashboard/gabinete" icon={Calendar} />
          <ShortcutButton label="Recadastramento" to="/dashboard/recadastro" icon={FileText} />
          <ShortcutButton label="Ver Relatórios" to="/dashboard/relatorios" icon={BarChart3} />
          <ShortcutButton label="Meus Dados" to="/dashboard/meus-dados" icon={User} />
          <ShortcutButton label="Avisos" to="/dashboard/avisos" icon={Megaphone} />
        </CardContent>
      </Card>
    </div>
  );
}

function NotificationItem({
  title,
  type,
  date,
  id = "1",
  category = "aviso",
}: {
  title: string;
  type: string;
  date: string;
  id?: string;
  category?: string;
}) {
  const path = category === "aviso" ? `/dashboard/avisos/${id}` : `/dashboard/solicitacoes/${id}`;

  return (
    <Link
      to={path as any}
      className="flex items-start justify-between border-b border-border/50 pb-2 last:border-0 last:pb-0 hover:bg-accent/5 p-1 rounded-md transition-colors group"
    >
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-0.5">
          <span
            className={`text-[9px] font-bold uppercase tracking-tighter ${type === "Urgente" ? "text-red-500" : "text-accent"}`}
          >
            {type}
          </span>
          <span className="text-[9px] text-muted-foreground">• {date}</span>
        </div>
        <p className="text-xs font-medium text-foreground leading-tight group-hover:text-accent transition-colors">
          {title}
        </p>
      </div>
      <div className="text-[10px] font-bold uppercase text-muted-foreground group-hover:text-accent p-1 ml-2 transition-colors">
        Ver
      </div>
    </Link>
  );
}

function CounterItem({
  label,
  count,
  color,
  type = "vínculo",
}: {
  label: string;
  count: number;
  color: string;
  type?: string;
}) {
  // Map label to a mock ID or filter
  const mockId =
    type === "pastoral"
      ? "visita-pastoral"
      : type === "diaconia"
        ? "diaconia-cesta"
        : type === "Pequeno Grupo"
          ? "novo-pg"
          : "novo-membro";

  return (
    <Link
      to={`/dashboard/solicitacoes/${mockId}` as any}
      className={`${color} rounded-lg p-2 flex flex-col items-center justify-center text-center transition-transform hover:scale-105 cursor-pointer`}
    >
      <span className="text-lg font-bold">{count}</span>
      <span className="text-[10px] uppercase font-bold tracking-tighter opacity-80">{label}</span>
    </Link>
  );
}

function ShortcutButton({ label, to, icon: Icon }: { label: string; to: string; icon: any }) {
  return (
    <Link
      to={to as any}
      className="flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-accent hover:text-white hover:border-accent transition-all group"
    >
      <div className="bg-accent/10 p-1.5 rounded-md group-hover:bg-white/20">
        <Icon className="h-3.5 w-3.5 text-accent group-hover:text-white" />
      </div>
      <span className="text-[10px] font-bold uppercase tracking-tight">{label}</span>
    </Link>
  );
}

export function RoleBlocks() {
  const { roles, isLoading } = usePermissions();

  const blocks = [
    {
      id: "admin",
      title: "Administração",
      icon: Settings,
      description: "Gestão de usuários, permissões e configurações globais.",
      role: "admin",
      path: "/dashboard/admin",
      reportPath: "/dashboard/relatorios?escopo=admin",
      order: 1,
    },
    {
      id: "pastor",
      title: "Conselho e Pastoral",
      icon: Users,
      description: "Acompanhamento do rebanho, aconselhamento e visitas.",
      role: "pastor",
      path: "/dashboard/pastoral",
      reportPath: "/dashboard/relatorios?escopo=pastoral",
      extraLinks: [
        {
          label: "Declarações enviadas",
          to: "/dashboard/recadastros",
        },
        {
          label: "Gabinete pastoral",
          to: "/dashboard/gabinete",
          search: { aba: "pastor" },
        },
      ],
      order: 2,
    },
    {
      id: "presbitero",
      title: "Conselho",
      icon: Users,
      description: "Gestão do Conselho, atas e decisões da igreja.",
      role: "presbitero",
      path: "/dashboard/pastoral",
      reportPath: "/dashboard/relatorios?escopo=pastoral",
      extraLinks: [
        {
          label: "Declarações enviadas",
          to: "/dashboard/recadastros",
        },
        {
          label: "Gabinete pastoral",
          to: "/dashboard/gabinete",
          search: { aba: "pastor" },
        },
      ],
      order: 3,
    },
    {
      id: "secretaria",
      title: "Secretaria",
      icon: ClipboardList,
      description: "Apoio operacional à Central de Solicitações e agenda do gabinete pastoral.",
      role: "secretaria",
      path: "/dashboard/solicitacoes",
      reportPath: "/dashboard/relatorios?escopo=secretaria",
      extraLink: {
        label: "Agenda do gabinete",
        to: "/dashboard/gabinete",
        search: { aba: "secretaria" },
      },
      onlyExactRole: true,
      order: 3.5,
    },
    {
      id: "diacono",
      title: "Diaconia",
      icon: HeartHandshake,
      description: "Demandas de assistência social e manutenção do templo.",
      role: "diacono",
      path: "/dashboard/diaconia",
      reportPath: "/dashboard/relatorios?escopo=diaconia",
      order: 4,
    },
    {
      id: "comunicacao",
      title: "Comunicação",
      icon: Megaphone,
      description: "Gestão de conteúdos, avisos e mensagens em massa.",
      role: "comunicacao",
      path: "/dashboard/comunicacao",
      reportPath: "/dashboard/relatorios?escopo=comunicacao",
      order: 5,
    },
    {
      id: "lider_ministerio",
      title: "Ministérios",
      icon: UsersRound,
      description: "Gestão dos ministérios e equipes de serviço.",
      role: "lider_ministerio",
      path: "/dashboard/ministerios",
      reportPath: "/dashboard/relatorios?escopo=ministerios",
      order: 6,
    },
    {
      id: "lider_pg",
      title: "Pequenos Grupos",
      icon: UsersRound,
      description: "Gestão do seu Pequeno Grupo e relatórios.",
      role: "lider_pg",
      path: "/dashboard/pequenos-grupos",
      reportPath: "/dashboard/relatorios?escopo=pg",
      order: 7,
    },
    {
      id: "missao",
      title: "Missões",
      icon: ExternalLink,
      description: "Gestão de projetos missionários e parcerias.",
      role: "responsavel_missao",
      path: "/dashboard/missoes",
      reportPath: "/dashboard/relatorios?escopo=missoes",
      order: 8,
    },
    {
      id: "membro",
      title: "Área do Membro",
      icon: Church,
      description: "Seus dados, solicitações e serviços profissionais.",
      role: "membro",
      path: "/dashboard/meus-dados",
      reportPath: "/dashboard/relatorios?escopo=membro",
      order: 9,
    },
    {
      id: "visitante",
      title: "Novo por aqui?",
      icon: UserPlus,
      description: "Complete seu cadastro e solicite vínculo.",
      role: "visitante",
      path: "/dashboard/meus-dados",
      reportPath: "/dashboard/relatorios?escopo=visitante",
      order: 10,
    },
  ];

  const visibleBlocks = useMemo(() => {
    if (!roles || roles.length === 0) return [];

    return blocks
      .filter((block) => {
        const hasRole = roles.includes(block.role as any);
        // Se for admin, pastor ou presbítero, o card de membro/visitante é redundante
        const isHighLevel = roles.some((r) => ["admin", "pastor", "presbitero"].includes(r));
        if (isHighLevel && (block.id === "membro" || block.id === "visitante")) return false;
        if ("onlyExactRole" in block && block.onlyExactRole) return hasRole;

        return hasRole || roles.includes("admin");
      })
      .sort((a, b) => a.order - b.order);
  }, [roles]);

  if (isLoading) return null;

  return (
    <div className="grid gap-6 md:grid-cols-2 mb-12">
      {visibleBlocks.map((block) => (
        <Card
          key={block.id}
          className="group relative flex flex-col hover:border-accent/40 transition-all hover:shadow-md overflow-hidden border-border/50"
        >
          <CardHeader className="pb-3">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-accent/10 p-2.5 text-accent transition-colors group-hover:bg-accent group-hover:text-white">
                <block.icon className="h-6 w-6" />
              </div>
              <CardTitle className="font-serif text-xl">{block.title}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <p className="text-sm leading-relaxed text-muted-foreground flex-1">
              {block.description}
            </p>
            <div className="mt-6 flex flex-wrap gap-2 pt-2">
              <Link
                to={block.path as any}
                className="z-10 inline-flex items-center justify-center rounded-md bg-accent px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-accent/90 active:scale-95"
              >
                Acessar Painel
              </Link>
              {"extraLinks" in block &&
                block.extraLinks?.map((extraLink) => (
                  <Link
                    key={extraLink.label}
                    to={extraLink.to as any}
                    search={"search" in extraLink ? (extraLink.search as any) : undefined}
                    className="z-10 inline-flex items-center justify-center rounded-md border border-accent/40 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-accent transition-colors hover:bg-accent/10 active:scale-95"
                  >
                    {extraLink.label}
                  </Link>
                ))}
              {"extraLink" in block && block.extraLink && (
                <Link
                  to={block.extraLink.to as any}
                  search={block.extraLink.search as any}
                  className="z-10 inline-flex items-center justify-center rounded-md border border-accent/40 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-accent transition-colors hover:bg-accent/10 active:scale-95"
                >
                  {block.extraLink.label}
                </Link>
              )}
              <Link
                to={block.reportPath as any}
                className="z-10 inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-muted active:scale-95"
              >
                Ver Relatórios
              </Link>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function MyRequests() {
  const requests = [
    { id: "1", type: "Vínculo de Membro", status: "Em Análise", date: "24/05/2024" },
    { id: "2", type: "Pedido de Oração", status: "Recebido", date: "20/05/2024" },
  ];

  return (
    <div className="mb-12">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-serif text-2xl font-bold">Minhas Solicitações</h2>
        <Link
          to="/dashboard/solicitacoes/nova"
          className="text-accent text-sm font-medium hover:underline flex items-center gap-1"
        >
          Nova Solicitação <PlusCircle className="h-4 w-4" />
        </Link>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        {requests.length > 0 ? (
          <div className="divide-y divide-border">
            {requests.map((req) => (
              <Link
                key={req.id}
                to={`/dashboard/minhas-solicitacoes/${req.id}` as any}
                className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="bg-accent/5 p-2 rounded-lg">
                    <FileText className="h-5 w-5 text-accent" />
                  </div>
                  <div>
                    <p className="font-bold text-sm">{req.type}</p>
                    <p className="text-xs text-muted-foreground">{req.date}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant="outline"
                    className="text-[10px] uppercase font-bold tracking-wider"
                  >
                    {req.status}
                  </Badge>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center">
            <p className="text-muted-foreground mb-4">
              Você ainda não possui solicitações abertas.
            </p>
            <Button asChild className="bg-accent hover:bg-accent/90">
              <Link to="/dashboard/solicitacoes/nova">Criar Nova Solicitação</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function QuickAccess() {
  const links = [
    { label: "Nossa igreja", to: "/nossa-igreja", icon: Church },
    { label: "Devocionais", to: "/devocionais", icon: BookOpen },
    { label: "Agenda", to: "/agenda", icon: Calendar },
    { label: "Boletins", to: "/boletins", icon: FileText },
    { label: "Ministérios", to: "/ministerios", icon: UsersRound },
    { label: "Liderança", to: "/lideranca", icon: Users },
    { label: "Pequenos Grupos", to: "/pequenos-grupos", icon: UsersRound },
    { label: "Missões", to: "/missoes", icon: ExternalLink },
    { label: "Perguntas frequentes", to: "/faq", icon: HelpCircle },
    { label: "Contato", to: "/contato", icon: Mail },
    { label: "Dízimos e ofertas", to: "/doacoes", icon: Heart },
    { label: "Meus dados", to: "/dashboard/meus-dados", icon: User },
    { label: "Recadastramento", to: "/dashboard/recadastro", icon: FileText },
    { label: "Gabinete pastoral", to: "/dashboard/gabinete", icon: Calendar },
    { label: "Minhas solicitações", to: "/dashboard/minhas-solicitacoes", icon: ClipboardList },
  ];

  return (
    <div className="mb-12">
      <h2 className="font-serif text-2xl font-bold mb-6">Acessos Rápidos</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {links.map((link) => (
          <Link
            key={link.label}
            to={link.to as any}
            className="flex flex-col items-center justify-center p-4 rounded-xl border border-border bg-card hover:border-accent/40 hover:shadow-sm transition-all text-center group"
          >
            <div className="bg-accent/5 p-3 rounded-full mb-3 group-hover:bg-accent group-hover:text-white transition-colors">
              <link.icon className="h-5 w-5 text-accent group-hover:text-white" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-tight text-foreground/80 leading-tight">
              {link.label}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
