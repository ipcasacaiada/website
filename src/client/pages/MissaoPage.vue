<script setup lang="ts">
import { ChevronLeft, Heart } from "lucide-vue-next";
import { useRoute } from "vue-router";

const route = useRoute();
const names: Record<string, string> = {
  "missao-sertao": "Missão Sertão",
  "projeto-ribeirinhos": "Projeto Ribeirinhos",
  "missao-europa": "Missão Europa",
  "traducao-biblica": "Tradução Bíblica",
};
const name = names[String(route.params.id)] ?? "Projeto Missionário";
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-12 md:px-8">
    <RouterLink to="/missoes" class="btn btn-ghost btn-sm mb-6 gap-2"><ChevronLeft class="h-4 w-4" /> Voltar para Missões</RouterLink>
    <h1 class="mb-4 text-4xl font-bold">{{ name }}</h1>
    <p class="mb-6 text-lg opacity-70">
      Apoio a projetos missionários através de obreiros locais, suporte logístico e oração.
    </p>
    <p class="mb-10 opacity-70">
      O projeto leva o Evangelho a comunidades onde a presença de igrejas cristãs reformadas ainda
      é escassa, em parceria com obreiros que conhecem a realidade local.
    </p>
    <RouterLink to="/doacoes" class="btn btn-accent gap-2"><Heart class="h-4 w-4" /> Contribuir com este projeto</RouterLink>
  </div>
</template>
