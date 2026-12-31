<script setup lang="ts">
import { ChevronLeft } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { auth, updateProfile } from "../auth";

const form = ref({
  name: "",
  phone: "",
  birth_date: "",
  address: "",
  marital_status: "",
  children_count: "",
});
const loading = ref(false);
const message = ref("");
const error = ref("");

onMounted(() => {
  if (!auth.user) return;
  form.value = {
    name: auth.user.name,
    phone: auth.user.phone ?? "",
    birth_date: auth.user.birth_date ?? "",
    address: auth.user.address ?? "",
    marital_status: auth.user.marital_status ?? "",
    children_count: auth.user.children_count?.toString() ?? "",
  };
});

async function submit() {
  message.value = "";
  error.value = "";
  loading.value = true;
  try {
    await updateProfile({
      ...form.value,
      children_count: form.value.children_count === "" ? null : Number(form.value.children_count),
    });
    message.value = "Dados atualizados com sucesso.";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Não foi possível salvar";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl px-4 py-12 md:px-8">
    <RouterLink to="/dashboard" class="btn btn-ghost btn-sm mb-6 gap-2"><ChevronLeft class="h-4 w-4" /> Voltar ao dashboard</RouterLink>
    <h1 class="mb-2 text-3xl font-bold">Meus dados</h1>
    <p class="mb-8 opacity-70">Atualize suas informações cadastrais.</p>

    <form class="card bg-card shadow-sm" @submit.prevent="submit">
      <div class="card-body grid gap-4 md:grid-cols-2">
        <label class="form-control md:col-span-2">
          <span class="label-text">Nome completo</span>
          <input v-model="form.name" class="input input-bordered w-full" required maxlength="120" />
        </label>
        <label class="form-control">
          <span class="label-text">Telefone</span>
          <input v-model="form.phone" class="input input-bordered w-full" />
        </label>
        <label class="form-control">
          <span class="label-text">Data de nascimento</span>
          <input v-model="form.birth_date" type="date" class="input input-bordered w-full" />
        </label>
        <label class="form-control md:col-span-2">
          <span class="label-text">Endereço completo</span>
          <input v-model="form.address" class="input input-bordered w-full" />
        </label>
        <label class="form-control">
          <span class="label-text">Estado civil</span>
          <input v-model="form.marital_status" class="input input-bordered w-full" />
        </label>
        <label class="form-control">
          <span class="label-text">Quantidade de filhos</span>
          <input v-model="form.children_count" type="number" min="0" class="input input-bordered w-full" />
        </label>
        <p v-if="message" class="alert alert-success md:col-span-2 py-2 text-sm">{{ message }}</p>
        <p v-if="error" class="alert alert-error md:col-span-2 py-2 text-sm">{{ error }}</p>
        <div class="md:col-span-2">
          <button type="submit" class="btn btn-accent" :disabled="loading">
            {{ loading ? "Salvando..." : "Salvar alterações" }}
          </button>
        </div>
      </div>
    </form>
  </div>
</template>
