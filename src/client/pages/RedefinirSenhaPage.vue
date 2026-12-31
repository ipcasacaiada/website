<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { resetPassword } from "../auth";
import AuthShell from "../components/AuthShell.vue";

const route = useRoute();
const router = useRouter();
const token = typeof route.query.token === "string" ? route.query.token : "";
const password = ref("");
const confirmPassword = ref("");
const loading = ref(false);
const error = ref("");

async function submit() {
  error.value = "";
  if (password.value !== confirmPassword.value) {
    error.value = "As senhas não coincidem";
    return;
  }
  loading.value = true;
  try {
    await resetPassword(token, password.value);
    await router.push("/dashboard");
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível redefinir a senha";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AuthShell>
    <h1 class="text-2xl font-bold">Definir nova senha</h1>
    <template v-if="token">
      <p class="mt-1 text-sm opacity-70">Escolha uma nova senha para sua conta.</p>
      <form class="mt-7 space-y-4" @submit.prevent="submit">
        <label class="form-control w-full">
          <span class="label-text">Nova senha</span>
          <input v-model="password" type="password" autocomplete="new-password" class="input input-bordered w-full" required minlength="8" />
        </label>
        <label class="form-control w-full">
          <span class="label-text">Confirmar nova senha</span>
          <input v-model="confirmPassword" type="password" autocomplete="new-password" class="input input-bordered w-full" required />
        </label>
        <p v-if="error" class="alert alert-error py-2 text-sm">{{ error }}</p>
        <button type="submit" class="btn btn-accent btn-block" :disabled="loading">
          {{ loading ? "Salvando..." : "Redefinir senha" }}
        </button>
      </form>
    </template>
    <template v-else>
      <p class="mt-4 text-sm opacity-70">O link de redefinição está incompleto ou expirou.</p>
      <RouterLink to="/recuperar-senha" class="btn btn-accent btn-block mt-6">Solicitar novo link</RouterLink>
    </template>
  </AuthShell>
</template>
