<script setup lang="ts">
import { ClipboardList, Megaphone, PlusCircle, User } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import type { RequestItem } from "@/shared/types";
import { ROLE_LABELS, STATUS_LABELS } from "@/shared/types";
import { api } from "../api";
import { auth } from "../auth";

const requests = ref<RequestItem[]>([]);
const loading = ref(true);

onMounted(async () => {
  try {
    const data = await api<{ requests: RequestItem[] }>("/api/requests");
    requests.value = data.requests.slice(0, 5);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div v-if="auth.user" class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <p class="text-xs uppercase tracking-[0.3em] text-accent">Portal IPCC</p>
    <h1 class="mt-2 text-3xl font-bold md:text-4xl">Bem-vindo, {{ auth.user.name }}</h1>
    <div class="mt-3 flex flex-wrap gap-2">
      <span class="badge badge-secondary">{{ ROLE_LABELS[auth.user.role] }}</span>
      <span class="badge badge-outline">{{ auth.user.email }}</span>
    </div>

    <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <RouterLink to="/dashboard/solicitacoes/nova" class="card bg-primary text-primary-content shadow-sm">
        <div class="card-body">
          <PlusCircle class="mb-2 h-7 w-7" />
          <h2 class="card-title">Nova solicitação</h2>
          <p class="text-sm opacity-80">Abra um pedido para a liderança.</p>
        </div>
      </RouterLink>
      <RouterLink to="/dashboard/solicitacoes" class="card bg-card shadow-sm">
        <div class="card-body">
          <ClipboardList class="mb-2 h-7 w-7 text-accent" />
          <h2 class="card-title">Solicitações</h2>
          <p class="text-sm opacity-70">Acompanhe seus pedidos.</p>
        </div>
      </RouterLink>
      <RouterLink to="/dashboard/meus-dados" class="card bg-card shadow-sm">
        <div class="card-body">
          <User class="mb-2 h-7 w-7 text-accent" />
          <h2 class="card-title">Meus dados</h2>
          <p class="text-sm opacity-70">Atualize suas informações.</p>
        </div>
      </RouterLink>
      <RouterLink to="/dashboard/avisos" class="card bg-card shadow-sm">
        <div class="card-body">
          <Megaphone class="mb-2 h-7 w-7 text-accent" />
          <h2 class="card-title">Avisos</h2>
          <p class="text-sm opacity-70">Comunicados da igreja.</p>
        </div>
      </RouterLink>
    </div>

    <section class="mt-10">
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-2xl font-bold">Solicitações recentes</h2>
        <RouterLink to="/dashboard/solicitacoes" class="link link-accent text-sm">Ver todas</RouterLink>
      </div>
      <div v-if="loading" class="opacity-60">Carregando...</div>
      <div v-else-if="requests.length === 0" class="rounded-xl border border-dashed border-border p-8 text-center opacity-60">
        Nenhuma solicitação encontrada.
      </div>
      <div v-else class="space-y-3">
        <RouterLink
          v-for="item in requests"
          :key="item.id"
          :to="`/dashboard/solicitacoes/${item.id}`"
          class="card bg-card shadow-sm transition hover:border-accent"
        >
          <div class="card-body flex-row flex-wrap items-center justify-between gap-2 py-4">
            <div>
              <p class="font-bold">{{ item.subject }}</p>
              <p class="text-sm opacity-60">{{ item.kind }} · {{ item.requester_name }}</p>
            </div>
            <span class="badge badge-outline">{{ STATUS_LABELS[item.status] }}</span>
          </div>
        </RouterLink>
      </div>
    </section>
  </div>
</template>
