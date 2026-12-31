<script setup lang="ts">
import { BookOpen, Clock, MapPin, Users } from "lucide-vue-next";

const classes = [
  { name: "Classe de Adultos", subject: "Estudo da Confissão de Fé", location: "Nave do Templo" },
  { name: "Classe de Jovens", subject: "Vida Cristã e Cosmovisão Reformada", location: "Sala 02" },
  { name: "Classe de Adolescentes", subject: "Fundamentos da Fé Cristã", location: "Sala 03" },
  { name: "Escola Dominical Infantil", subject: "Histórias Bíblicas e Catecismo", location: "Salas Infantis" },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-4 flex items-center gap-3 text-4xl font-bold"><BookOpen class="h-8 w-8 text-accent" /> Escola de Vida (EDV)</h1>
    <p class="mb-10 max-w-3xl opacity-70">
      A EDV acontece todos os domingos às 10h30, logo após o culto matutino. Não é necessário
      inscrição prévia.
    </p>
    <div class="grid gap-6 md:grid-cols-2">
      <div v-for="item in classes" :key="item.name" class="card bg-card shadow-sm">
        <div class="card-body">
          <h2 class="card-title">{{ item.name }}</h2>
          <p class="text-xs font-bold uppercase tracking-widest text-accent">Tema Atual</p>
          <p class="opacity-70">{{ item.subject }}</p>
          <div class="flex flex-wrap gap-4 text-sm opacity-60">
            <span class="flex items-center gap-1"><Users class="h-4 w-4" /> Professor</span>
            <span class="flex items-center gap-1"><Clock class="h-4 w-4" /> Domingo · 10h30</span>
            <span class="flex items-center gap-1"><MapPin class="h-4 w-4" /> {{ item.location }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
