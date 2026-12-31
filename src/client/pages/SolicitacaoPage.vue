<script setup lang="ts">
import { ChevronLeft } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import type { RequestDetail, RequestStatus } from "@/shared/types";
import { STAFF_ROLES, STATUS_LABELS } from "@/shared/types";
import { api, patch, post } from "../api";
import { auth } from "../auth";

const route = useRoute();
const request = ref<RequestDetail | null>(null);
const loading = ref(true);
const error = ref("");
const reply = ref("");
const internal = ref(false);
const busy = ref(false);

const isStaff = computed(() => (auth.user ? STAFF_ROLES.includes(auth.user.role) : false));
const isOwner = computed(() => request.value?.user_id === auth.user?.id);
const closed = computed(() => request.value?.status === "done" || request.value?.status === "cancelled");

async function load() {
  loading.value = true;
  try {
    const data = await api<{ request: RequestDetail }>(`/api/requests/${route.params.id}`);
    request.value = data.request;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível carregar a solicitação";
  } finally {
    loading.value = false;
  }
}

async function sendReply() {
  if (!reply.value.trim()) return;
  busy.value = true;
  error.value = "";
  try {
    await post(`/api/requests/${route.params.id}/messages`, {
      body: reply.value,
      internal: internal.value && isStaff.value,
    });
    reply.value = "";
    internal.value = false;
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível enviar a mensagem";
  } finally {
    busy.value = false;
  }
}

async function changeStatus(status: RequestStatus) {
  busy.value = true;
  error.value = "";
  try {
    await patch(`/api/requests/${route.params.id}`, { status });
    await load();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível alterar o status";
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 py-12 md:px-8">
    <RouterLink to="/dashboard/solicitacoes" class="btn btn-ghost btn-sm mb-6 gap-2">
      <ChevronLeft class="h-4 w-4" /> Voltar para solicitações
    </RouterLink>

    <div v-if="loading" class="opacity-60">Carregando...</div>
    <p v-else-if="error && !request" class="alert alert-error">{{ error }}</p>

    <template v-else-if="request">
      <div class="card bg-card shadow-sm">
        <div class="card-body">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-widest text-accent">{{ request.kind }}</p>
              <h1 class="mt-1 text-3xl font-bold">{{ request.subject }}</h1>
              <p class="mt-1 text-sm opacity-60">
                Solicitante: {{ request.requester_name }} · {{ new Date(request.created_at).toLocaleString("pt-BR") }}
              </p>
            </div>
            <span class="badge badge-lg badge-outline">{{ STATUS_LABELS[request.status] }}</span>
          </div>

          <p class="mt-4 whitespace-pre-wrap opacity-80">{{ request.description }}</p>

          <div v-if="isStaff" class="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <span class="text-sm font-bold">Alterar status:</span>
            <select
              class="select select-bordered select-sm"
              :value="request.status"
              :disabled="busy"
              @change="changeStatus(($event.target as HTMLSelectElement).value as RequestStatus)"
            >
              <option v-for="(label, key) in STATUS_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </div>
          <div v-else-if="isOwner && request.status === 'open'" class="mt-4 border-t border-border pt-4">
            <button class="btn btn-outline btn-error btn-sm" :disabled="busy" @click="changeStatus('cancelled')">
              Cancelar solicitação
            </button>
          </div>
        </div>
      </div>

      <section class="mt-8">
        <h2 class="mb-4 text-2xl font-bold">Conversa</h2>
        <div v-if="request.messages.length === 0" class="rounded-xl border border-dashed border-border p-6 text-center opacity-60">
          Nenhuma mensagem ainda.
        </div>
        <div v-else class="space-y-3">
          <div
            v-for="message in request.messages"
            :key="message.id"
            class="rounded-xl border p-4"
            :class="message.internal ? 'border-warning bg-warning/10' : 'border-border bg-card'"
          >
            <div class="mb-1 flex items-center justify-between gap-2 text-sm">
              <span class="font-bold">
                {{ message.author_name ?? "Sistema" }}
                <span v-if="message.internal" class="badge badge-warning badge-sm ml-2">Interno</span>
              </span>
              <span class="text-xs opacity-60">{{ new Date(message.created_at).toLocaleString("pt-BR") }}</span>
            </div>
            <p class="whitespace-pre-wrap opacity-80">{{ message.body }}</p>
          </div>
        </div>
      </section>

      <section v-if="!closed" class="card mt-6 bg-card shadow-sm">
        <div class="card-body">
          <h2 class="card-title">Responder</h2>
          <textarea v-model="reply" class="textarea textarea-bordered min-h-28" placeholder="Escreva sua mensagem..."></textarea>
          <label v-if="isStaff" class="label cursor-pointer justify-start gap-2">
            <input v-model="internal" type="checkbox" class="checkbox checkbox-warning checkbox-sm" />
            <span class="label-text">Observação interna (não visível ao solicitante)</span>
          </label>
          <p v-if="error" class="alert alert-error py-2 text-sm">{{ error }}</p>
          <div>
            <button class="btn btn-accent" :disabled="busy || !reply.trim()" @click="sendReply">
              {{ busy ? "Enviando..." : "Enviar" }}
            </button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
