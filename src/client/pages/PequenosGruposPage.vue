<script setup lang="ts">
import { ChevronRight, Clock, MapPin, Users } from "lucide-vue-next";

const groups = [
  { name: "PG Centro", leader: "Presb. João Silva", region: "Centro", time: "Terça · 20h" },
  { name: "PG Oeste", leader: "Diác. Marcos Souza", region: "Pinheiros", time: "Quinta · 19h30" },
  { name: "PG Sul", leader: "Irmão Carlos Lima", region: "Santo Amaro", time: "Sábado · 18h" },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-4 text-4xl font-bold">Pequenos Grupos</h1>
    <p class="mb-10 max-w-3xl opacity-70">
      Os Pequenos Grupos são encontros semanais nos lares para estudo bíblico, oração e cuidado
      mútuo.
    </p>
    <div class="space-y-4">
      <div v-for="group in groups" :key="group.name" class="card bg-card shadow-sm">
        <div class="card-body flex-row flex-wrap items-center justify-between gap-4">
          <div class="flex gap-4">
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent/10">
              <Users class="h-6 w-6 text-accent" />
            </div>
            <div>
              <h2 class="card-title">{{ group.name }}</h2>
              <p class="text-sm font-medium opacity-70">Líder: {{ group.leader }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-x-6 gap-y-2 text-sm opacity-70">
            <span class="flex items-center gap-2"><MapPin class="h-4 w-4 text-accent" /> {{ group.region }}</span>
            <span class="flex items-center gap-2"><Clock class="h-4 w-4 text-accent" /> {{ group.time }}</span>
          </div>
          <RouterLink to="/contato" class="btn btn-outline btn-accent btn-sm gap-2">
            Solicitar participação <ChevronRight class="h-4 w-4" />
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
