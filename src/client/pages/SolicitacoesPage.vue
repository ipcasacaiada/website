<script setup lang="ts">
import { PlusCircle, Search } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import type { RequestItem } from "@/shared/types";
import { STATUS_LABELS } from "@/shared/types";
import { api } from "../api";

const requests = ref<RequestItem[]>([]);
const loading = ref(true);
const search = ref("");
const status = ref("all");

const filtered = computed(() =>
  requests.value.filter((item) => {
    const matchesSearch = `${item.subject} ${item.requester_name ?? ""} ${item.kind}`
      .toLowerCase()
      .includes(search.value.toLowerCase());
    const matchesStatus = status.value === "all" || item.status === status.value;
    return matchesSearch && matchesStatus;
  }),
);

onMounted(async () => {
  try {
    const data = await api<{ requests: RequestItem[] }>("/api/requests");
    requests.value = data.requests;
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold">Solicitações</h1>
        <p class="opacity-70">Acompanhe os pedidos abertos pelo portal.</p>
      </div>
      <RouterLink to="/dashboard/solicitacoes/nova" class="btn btn-accent gap-2"><PlusCircle class="h-4 w-4" /> Nova solicitação</RouterLink>
    </div>

    <div class="mb-6 flex flex-wrap gap-3">
      <label class="input input-bordered flex flex-1 items-center gap-2"><Search class="h-4 w-4 opacity-60" /><input v-model="search" class="grow" placeholder="Buscar por assunto ou solicitante" /></label>
      <select v-model="status" class="select select-bordered">
        <option value="all">Todos os status</option>
        <option v-for="(label, key) in STATUS_LABELS" :key="key" :value="key">{{ label }}</option>
      </select>
    </div>

    <div v-if="loading" class="opacity-60">Carregando...</div>
    <div v-else-if="filtered.length === 0" class="rounded-xl border border-dashed border-border p-10 text-center opacity-60">
      Nenhuma solicitação encontrada.
    </div>
    <div v-else class="overflow-x-auto rounded-xl border border-border bg-card">
      <table class="table">
        <thead>
          <tr>
            <th>Assunto</th>
            <th>Tipo</th>
            <th>Solicitante</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in filtered" :key="item.id">
            <td class="font-medium">{{ item.subject }}</td>
            <td class="text-sm opacity-70">{{ item.kind }}</td>
            <td class="text-sm">{{ item.requester_name }}</td>
            <td><span class="badge badge-outline">{{ STATUS_LABELS[item.status] }}</span></td>
            <td class="text-right">
              <RouterLink :to="`/dashboard/solicitacoes/${item.id}`" class="btn btn-ghost btn-sm">Ver</RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
