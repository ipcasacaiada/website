<script setup lang="ts">
import { Calendar, ChevronLeft, Megaphone } from "lucide-vue-next";

const notices = [
  {
    title: "Reunião Extraordinária de Líderes",
    date: "28/05/2026 · 19h30",
    body: "Haverá uma reunião extraordinária para alinhamento das escalas do próximo mês e planejamento da conferência anual.",
  },
  {
    title: "Escala de Recepção",
    date: "25/05/2026",
    body: "A escala de recepção do próximo mês já está disponível com a coordenação de ministérios.",
  },
];
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-12 md:px-8">
    <RouterLink to="/dashboard" class="btn btn-ghost btn-sm mb-6 gap-2"><ChevronLeft class="h-4 w-4" /> Voltar ao dashboard</RouterLink>
    <h1 class="mb-8 flex items-center gap-3 text-3xl font-bold"><Megaphone class="h-7 w-7 text-accent" /> Avisos Internos</h1>
    <div class="space-y-4">
      <article v-for="notice in notices" :key="notice.title" class="card bg-card shadow-sm">
        <div class="card-body">
          <span class="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-accent"><Calendar class="h-3 w-3" /> {{ notice.date }}</span>
          <h2 class="card-title">{{ notice.title }}</h2>
          <p class="opacity-70">{{ notice.body }}</p>
        </div>
      </article>
    </div>
  </div>
</template>
