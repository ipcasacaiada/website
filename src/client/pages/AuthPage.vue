<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { resendConfirmation, signIn, signUp } from "../auth";
import AuthShell from "../components/AuthShell.vue";

const route = useRoute();
const router = useRouter();
const isSignup = computed(() => route.path === "/signup");

const name = ref("");
const email = ref("");
const password = ref("");
const loading = ref(false);
const resending = ref(false);
const error = ref("");
const message = ref("");
const sentTo = ref<string | null>(null);

watch(
  () => route.path,
  () => {
    sentTo.value = null;
    error.value = "";
    message.value = "";
  },
);

async function submit() {
  error.value = "";
  message.value = "";
  loading.value = true;
  try {
    if (isSignup.value) {
      await signUp(name.value, email.value, password.value);
      sentTo.value = email.value;
    } else {
      await signIn(email.value, password.value);
      await router.push(String(route.query.redirect ?? "/dashboard"));
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível concluir a operação";
  } finally {
    loading.value = false;
  }
}

async function resend() {
  const target = sentTo.value ?? email.value;
  if (!target) {
    error.value = "Informe seu e-mail para reenviar a confirmação.";
    return;
  }
  error.value = "";
  message.value = "";
  resending.value = true;
  try {
    await resendConfirmation(target);
    message.value = "Se houver uma conta pendente, enviaremos um novo link de confirmação.";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível reenviar";
  } finally {
    resending.value = false;
  }
}
</script>

<template>
  <AuthShell>
    <h1 class="font-serif text-2xl font-bold text-foreground">
      {{ sentTo ? "Confirme seu e-mail" : isSignup ? "Crie sua conta" : "Acesso ao Portal" }}
    </h1>
    <p class="mt-1 text-sm text-muted-foreground">
      {{
        sentTo
          ? "Enviamos um link de confirmação para ativar sua conta."
          : isSignup
            ? "Cadastro inicial — você poderá completar seu perfil depois."
            : "Entre com suas credenciais de membro."
      }}
    </p>

    <template v-if="sentTo">
      <p class="mt-4 text-sm text-muted-foreground">
        Enviamos um link de confirmação para <strong class="text-foreground">{{ sentTo }}</strong>.
        O link expira em 24 horas.
      </p>
      <p v-if="error" class="alert alert-error mt-4 py-2 text-sm">{{ error }}</p>
      <p v-if="message" class="alert alert-success mt-4 py-2 text-sm">{{ message }}</p>
      <button class="btn btn-accent btn-block mt-6" :disabled="resending" @click="resend">
        {{ resending ? "Reenviando..." : "Reenviar e-mail" }}
      </button>
      <p class="mt-6 text-center text-sm text-muted-foreground">
        Já confirmou?
        <RouterLink to="/login" class="font-medium text-accent hover:underline">Entrar</RouterLink>
      </p>
    </template>

    <template v-else>
      <div class="mt-6 grid grid-cols-2 rounded-lg border border-border bg-card p-1">
        <RouterLink
          to="/login"
          class="rounded-md px-3 py-2 text-center text-sm font-medium transition-colors"
          :class="!isSignup ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
        >
          Entrar
        </RouterLink>
        <RouterLink
          to="/signup"
          class="rounded-md px-3 py-2 text-center text-sm font-medium transition-colors"
          :class="isSignup ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'"
        >
          Criar conta
        </RouterLink>
      </div>

      <form class="mt-6 space-y-4" @submit.prevent="submit">
        <label v-if="isSignup" class="form-control w-full">
          <span class="label-text">Nome completo</span>
          <input v-model="name" class="input input-bordered w-full" required maxlength="120" />
        </label>

        <label class="form-control w-full">
          <span class="label-text">E-mail</span>
          <input
            v-model="email"
            type="email"
            autocomplete="email"
            class="input input-bordered w-full"
            required
          />
        </label>

        <label class="form-control w-full">
          <span class="label-text flex justify-between">
            Senha
            <RouterLink
              v-if="!isSignup"
              to="/recuperar-senha"
              class="text-xs font-medium text-accent hover:underline"
            >
              Esqueceu a senha?
            </RouterLink>
          </span>
          <input
            v-model="password"
            type="password"
            :autocomplete="isSignup ? 'new-password' : 'current-password'"
            class="input input-bordered w-full"
            required
            :minlength="isSignup ? 8 : undefined"
          />
          <span v-if="isSignup" class="label-text-alt text-muted-foreground">
            Mínimo 8 caracteres, com maiúsculas, minúsculas e números.
          </span>
        </label>

        <p v-if="error" class="alert alert-error py-2 text-sm">{{ error }}</p>
        <p v-if="message" class="alert alert-success py-2 text-sm">{{ message }}</p>

        <button type="submit" class="btn btn-accent btn-block" :disabled="loading">
          {{
            loading
              ? isSignup
                ? "Criando..."
                : "Entrando..."
              : isSignup
                ? "Criar conta"
                : "Entrar"
          }}
        </button>

        <button
          v-if="!isSignup"
          type="button"
          class="btn btn-ghost btn-sm btn-block text-xs text-muted-foreground"
          :disabled="resending"
          @click="resend"
        >
          {{ resending ? "Reenviando..." : "Não recebeu o e-mail de confirmação? Reenviar" }}
        </button>
      </form>
    </template>
  </AuthShell>
</template>
