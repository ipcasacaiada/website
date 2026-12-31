import { createRouter, createWebHistory } from "vue-router";
import { auth } from "./auth";

const routes = [
  { path: "/", component: () => import("./pages/HomePage.vue") },
  { path: "/nossa-igreja", component: () => import("./pages/NossaIgrejaPage.vue") },
  { path: "/agenda", component: () => import("./pages/AgendaPage.vue") },
  { path: "/boletins", component: () => import("./pages/BoletinsPage.vue") },
  { path: "/devocionais", component: () => import("./pages/DevocionaisPage.vue") },
  { path: "/ministerios", component: () => import("./pages/MinisteriosPage.vue") },
  { path: "/lideranca", component: () => import("./pages/LiderancaPage.vue") },
  { path: "/pequenos-grupos", component: () => import("./pages/PequenosGruposPage.vue") },
  { path: "/missoes", component: () => import("./pages/MissoesPage.vue") },
  { path: "/missoes/:id", component: () => import("./pages/MissaoPage.vue") },
  { path: "/congregacoes", component: () => import("./pages/CongregacoesPage.vue") },
  { path: "/edv", component: () => import("./pages/EdvPage.vue") },
  { path: "/faq", component: () => import("./pages/FaqPage.vue") },
  { path: "/doacoes", component: () => import("./pages/DoacoesPage.vue") },
  { path: "/contato", component: () => import("./pages/ContatoPage.vue") },
  {
    path: "/servicos-membros",
    component: () => import("./pages/ServicosMembrosPage.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/login",
    component: () => import("./pages/AuthPage.vue"),
    meta: { guestOnly: true, hideChrome: true },
  },
  {
    path: "/signup",
    component: () => import("./pages/AuthPage.vue"),
    meta: { guestOnly: true, hideChrome: true },
  },
  {
    path: "/confirmar-email",
    component: () => import("./pages/ConfirmarEmailPage.vue"),
    meta: { hideChrome: true },
  },
  {
    path: "/recuperar-senha",
    component: () => import("./pages/RecuperarSenhaPage.vue"),
    meta: { guestOnly: true, hideChrome: true },
  },
  {
    path: "/redefinir-senha",
    component: () => import("./pages/RedefinirSenhaPage.vue"),
    meta: { hideChrome: true },
  },
  {
    path: "/dashboard",
    component: () => import("./pages/DashboardPage.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/dashboard/meus-dados",
    component: () => import("./pages/MeusDadosPage.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/dashboard/solicitacoes",
    component: () => import("./pages/SolicitacoesPage.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/dashboard/solicitacoes/nova",
    component: () => import("./pages/NovaSolicitacaoPage.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/dashboard/solicitacoes/:id",
    component: () => import("./pages/SolicitacaoPage.vue"),
    meta: { requiresAuth: true },
  },
  { path: "/dashboard/avisos", component: () => import("./pages/AvisosPage.vue") },
  { path: "/:pathMatch(.*)*", component: () => import("./pages/NotFoundPage.vue") },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !auth.user) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  if (to.meta.guestOnly && auth.user) {
    return "/dashboard";
  }
});
