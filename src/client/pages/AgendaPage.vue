<script setup lang="ts">
import { Calendar, ChevronRight, Clock, MapPin } from "lucide-vue-next";

const schedule = [
  { title: "Culto Matutino", day: "Domingo", time: "09h" },
  { title: "Escola Dominical (EDV)", day: "Domingo", time: "10h30" },
  { title: "Culto Vespertino", day: "Domingo", time: "18h" },
  { title: "Oração e Estudo", day: "Quarta-feira", time: "20h" },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-10 text-4xl font-bold">Agenda</h1>
    <div class="grid gap-10 lg:grid-cols-[1fr_1.5fr]">
      <section>
        <h2 class="mb-6 flex items-center gap-2 text-2xl font-bold"><Clock class="h-5 w-5 text-accent" /> Horários Regulares</h2>
        <div class="space-y-3">
          <div v-for="item in schedule" :key="item.title" class="flex items-center justify-between rounded-xl border border-border bg-card p-4">
            <div>
              <p class="font-bold">{{ item.title }}</p>
              <p class="text-sm opacity-60">{{ item.day }}</p>
            </div>
            <span class="font-serif font-bold text-accent">{{ item.time }}</span>
          </div>
        </div>
        <div class="mt-6 rounded-xl bg-muted p-5">
          <h3 class="mb-2 font-bold">Visite-nos</h3>
          <p class="text-sm opacity-70">Nossas reuniões são abertas a todos. Será uma alegria receber você.</p>
        </div>
      </section>

      <section>
        <h2 class="mb-6 flex items-center gap-2 text-2xl font-bold"><Calendar class="h-5 w-5 text-accent" /> Próximos Eventos</h2>
        <div class="space-y-4">
          <div v-for="event in ['Culto e Ceia', 'Reunião de Oração', 'Estudo Bíblico']" :key="event" class="card bg-card shadow-sm">
            <div class="card-body">
              <span class="badge badge-accent badge-outline gap-1"><MapPin class="h-3 w-3" /> Domingo · 09h</span>
              <h3 class="card-title">{{ event }}</h3>
              <p class="opacity-70">Informações e detalhes serão publicados em breve.</p>
              <div class="mt-2 flex items-center gap-1 text-sm font-medium text-accent">Ver detalhes <ChevronRight class="h-4 w-4" /></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
