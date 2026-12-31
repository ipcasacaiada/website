<script setup lang="ts">
import { ChevronRight, Globe } from "lucide-vue-next";

const projects = [
  { id: "missao-sertao", name: "Missão Sertão", summary: "Apoio à plantação de igrejas no sertão nordestino.", tags: ["Plantação", "Brasil"] },
  { id: "projeto-ribeirinhos", name: "Projeto Ribeirinhos", summary: "Assistência espiritual e social às comunidades da Amazônia.", tags: ["Social", "Brasil"] },
  { id: "missao-europa", name: "Missão Europa", summary: "Revitalização de igrejas reformadas na Europa.", tags: ["Revitalização", "Global"] },
  { id: "traducao-biblica", name: "Tradução Bíblica", summary: "Parceria com agências de tradução bíblica.", tags: ["Tradução", "Global"] },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-4 flex items-center gap-3 text-4xl font-bold"><Globe class="h-8 w-8 text-accent" /> Missões</h1>
    <p class="mb-10 max-w-3xl opacity-70">
      Dedicamos parte de nossos recursos e orações para a expansão do Reino de Deus local e
      globalmente.
    </p>
    <div class="grid gap-6 md:grid-cols-2">
      <RouterLink
        v-for="project in projects"
        :key="project.id"
        :to="`/missoes/${project.id}`"
        class="card bg-card shadow-sm transition hover:border-accent"
      >
        <div class="card-body">
          <div class="flex gap-2">
            <span v-for="tag in project.tags" :key="tag" class="badge badge-accent badge-outline">{{ tag }}</span>
          </div>
          <h2 class="card-title">{{ project.name }}</h2>
          <p class="opacity-70">{{ project.summary }}</p>
          <span class="mt-2 flex items-center gap-1 text-sm font-medium text-accent">Ver projeto <ChevronRight class="h-4 w-4" /></span>
        </div>
      </RouterLink>
    </div>
  </div>
</template>
