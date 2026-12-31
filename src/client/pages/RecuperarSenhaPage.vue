<script setup lang="ts">
import { ref } from "vue";
import { requestPasswordReset } from "../auth";
import AuthShell from "../components/AuthShell.vue";

const email = ref("");
const loading = ref(false);
const sent = ref(false);
const error = ref("");

async function submit() {
  error.value = "";
  loading.value = true;
  try {
    await requestPasswordReset(email.value);
    sent.value = true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível enviar o link";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AuthShell>
    <h1 class="text-2xl font-bold">Recuperar senha</h1>
    <template v-if="sent">
      <p class="mt-4 text-sm opacity-70">
        Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha. O link
        expira em 1 hora.
      </p>
      <RouterLink to="/login" class="btn btn-accent btn-block mt-6">Voltar ao acesso</RouterLink>
    </template>
    <template v-else>
      <p class="mt-1 text-sm opacity-70">Informe seu e-mail para receber o link de redefinição.</p>
      <form class="mt-7 space-y-4" @submit.prevent="submit">
        <label class="form-control w-full">
          <span class="label-text">E-mail</span>
          <input v-model="email" type="email" autocomplete="email" class="input input-bordered w-full" required />
        </label>
        <p v-if="error" class="alert alert-error py-2 text-sm">{{ error }}</p>
        <button type="submit" class="btn btn-accent btn-block" :disabled="loading">
          {{ loading ? "Enviando..." : "Enviar link" }}
        </button>
      </form>
      <p class="mt-6 text-center text-sm opacity-70">
        Lembrou a senha? <RouterLink to="/login" class="link link-accent">Entrar</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>
