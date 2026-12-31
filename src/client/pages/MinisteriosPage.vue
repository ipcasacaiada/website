<script setup lang="ts">
import { BookOpen, Globe, Heart, Music, Shield, Users } from "lucide-vue-next";

const ministries = [
  { name: "Ensino", icon: BookOpen, summary: "Dedicado à Escola de Vida e formação teológica da igreja.", to: "/edv" },
  { name: "Música e Louvor", icon: Music, summary: "Zela pela adoração através da música, salmos e hinos." },
  { name: "Ação Social", icon: Heart, summary: "Cuidado prático com os necessitados e apoio à comunidade." },
  { name: "Mulheres", icon: Users, summary: "Comunhão e edificação mútua entre as irmãs da igreja." },
  { name: "Homens", icon: Shield, summary: "Doutrina e vida cristã para o público masculino." },
  { name: "Infantil", icon: Globe, summary: "Ensino bíblico lúdico e seguro para as crianças." },
];
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-12 md:px-8">
    <h1 class="mb-4 text-4xl font-bold">Ministérios</h1>
    <p class="mb-10 max-w-2xl opacity-70">
      Cada membro é chamado para servir ao corpo de Cristo segundo os dons concedidos pelo Espírito.
    </p>
    <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="item in ministries" :key="item.name" class="card bg-card shadow-sm">
        <div class="card-body">
          <component :is="item.icon" class="mb-2 h-10 w-10 text-accent" />
          <h2 class="card-title">{{ item.name }}</h2>
          <p class="opacity-70">{{ item.summary }}</p>
          <RouterLink v-if="item.to" :to="item.to" class="btn btn-outline btn-accent btn-sm mt-4">
            Saber mais
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
