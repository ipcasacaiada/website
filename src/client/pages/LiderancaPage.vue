<script setup lang="ts">
import { Mail } from "lucide-vue-next";

const elders = ["João da Silva", "Marcos Oliveira", "Antônio Santos"];
const deacons = ["Ricardo Lima", "Paulo Souza", "Marcelo Costa", "Fábio Mendes"];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-4 text-4xl font-bold">Liderança</h1>
    <p class="mb-10 max-w-3xl opacity-70">
      A igreja é governada por um Conselho de presbíteros e servida por uma Junta Diaconal, segundo
      o modelo bíblico de governo presbiteriano.
    </p>

    <section class="mb-12">
      <h2 class="mb-4 text-2xl font-bold">Pastor Titular</h2>
      <div class="card bg-card shadow-sm">
        <div class="card-body">
          <h3 class="card-title">Rev. Nome do Pastor</h3>
          <p class="text-sm font-bold uppercase tracking-widest text-accent">Pastor Titular</p>
          <p class="opacity-70">Breve descrição sobre o pastor e seu ministério na igreja.</p>
          <button class="btn btn-outline btn-accent btn-sm mt-4 w-fit gap-2"><Mail class="h-4 w-4" /> Entrar em contato</button>
        </div>
      </div>
    </section>

    <section class="mb-12">
      <h2 class="mb-4 text-2xl font-bold">Presbíteros</h2>
      <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        <div v-for="name in elders" :key="name" class="card bg-card shadow-sm">
          <div class="card-body">
            <h3 class="font-bold">{{ name }}</h3>
            <p class="text-xs uppercase tracking-widest opacity-60">Conselho</p>
          </div>
        </div>
      </div>
    </section>

    <section>
      <h2 class="mb-4 text-2xl font-bold">Diáconos</h2>
      <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        <div v-for="name in deacons" :key="name" class="card bg-card shadow-sm">
          <div class="card-body">
            <h3 class="font-bold">{{ name }}</h3>
            <p class="text-xs uppercase tracking-widest opacity-60">Junta Diaconal</p>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
