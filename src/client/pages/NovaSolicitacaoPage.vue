<script setup lang="ts">
import { ChevronLeft } from "lucide-vue-next";
import { ref } from "vue";
import { useRouter } from "vue-router";
import type { RequestItem } from "@/shared/types";
import { REQUEST_KINDS } from "@/shared/types";
import { post } from "../api";

const router = useRouter();
const kind = ref(REQUEST_KINDS[0]);
const subject = ref("");
const description = ref("");
const loading = ref(false);
const error = ref("");

async function submit() {
  error.value = "";
  loading.value = true;
  try {
    const data = await post<{ ok: true; request: RequestItem }>("/api/requests", {
      kind: kind.value,
      subject: subject.value,
      description: description.value,
    });
    await router.push(`/dashboard/solicitacoes/${data.request.id}`);
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível abrir a solicitação";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl px-4 py-12 md:px-8">
    <RouterLink to="/dashboard" class="btn btn-ghost btn-sm mb-6 gap-2"><ChevronLeft class="h-4 w-4" /> Voltar ao dashboard</RouterLink>
    <h1 class="mb-2 text-3xl font-bold">Nova solicitação</h1>
    <p class="mb-8 opacity-70">Preencha os dados abaixo para abrir um novo pedido.</p>

    <form class="card bg-card shadow-sm" @submit.prevent="submit">
      <div class="card-body space-y-4">
        <label class="form-control w-full">
          <span class="label-text">Tipo de solicitação</span>
          <select v-model="kind" class="select select-bordered w-full">
            <option v-for="option in REQUEST_KINDS" :key="option" :value="option">{{ option }}</option>
          </select>
        </label>
        <label class="form-control w-full">
          <span class="label-text">Assunto</span>
          <input v-model="subject" class="input input-bordered w-full" required minlength="3" maxlength="120" />
        </label>
        <label class="form-control w-full">
          <span class="label-text">Descrição</span>
          <textarea v-model="description" class="textarea textarea-bordered min-h-36" required minlength="5" maxlength="2000"></textarea>
        </label>
        <p v-if="error" class="alert alert-error py-2 text-sm">{{ error }}</p>
        <div class="flex gap-3">
          <button type="submit" class="btn btn-accent" :disabled="loading">
            {{ loading ? "Enviando..." : "Abrir solicitação" }}
          </button>
          <RouterLink to="/dashboard" class="btn btn-ghost">Cancelar</RouterLink>
        </div>
      </div>
    </form>
  </div>
</template>
