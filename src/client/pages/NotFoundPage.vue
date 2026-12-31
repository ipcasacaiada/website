<script setup lang="ts">
import { ArrowLeft } from "lucide-vue-next";
</script>

<template>
  <div class="mx-auto flex max-w-md flex-col items-center px-4 py-32 text-center">
    <h1 class="text-6xl font-bold">404</h1>
    <h2 class="mt-4 text-2xl font-bold">Página não encontrada</h2>
    <p class="mt-2 opacity-70">A página que você procura não existe ou foi movida.</p>
    <RouterLink to="/" class="btn btn-primary mt-6 gap-2"><ArrowLeft class="h-4 w-4" /> Voltar ao início</RouterLink>
  </div>
</template>
