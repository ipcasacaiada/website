<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { confirmEmail } from "../auth";
import AuthShell from "../components/AuthShell.vue";

const route = useRoute();
const status = ref<"loading" | "success" | "error">("loading");
const message = ref("");

onMounted(async () => {
  const token = typeof route.query.token === "string" ? route.query.token : "";
  if (!token) {
    status.value = "error";
    message.value = "O link de confirmação está incompleto.";
    return;
  }
  try {
    await confirmEmail(token);
    status.value = "success";
  } catch (err) {
    status.value = "error";
    message.value = err instanceof Error ? err.message : "Não foi possível confirmar seu e-mail.";
  }
});
</script>

<template>
  <AuthShell>
    <h1 class="text-2xl font-bold">Confirmação de e-mail</h1>
    <p v-if="status === 'loading'" class="mt-4 text-sm opacity-70">Confirmando seu e-mail...</p>
    <template v-else-if="status === 'success'">
      <p class="mt-4 text-sm opacity-70">
        Seu e-mail foi confirmado e sua conta está ativa. Você já está conectado.
      </p>
      <RouterLink to="/dashboard" class="btn btn-accent btn-block mt-6">Ir para o portal</RouterLink>
    </template>
    <template v-else>
      <p class="mt-4 text-sm opacity-70">{{ message }}</p>
      <RouterLink to="/login" class="btn btn-accent btn-block mt-6">Voltar ao acesso</RouterLink>
    </template>
  </AuthShell>
</template>
