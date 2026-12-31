<script setup lang="ts">
import { Briefcase, Mail } from "lucide-vue-next";

const services = [
  { name: "José Silva", service: "Contabilidade", summary: "Assessoria contábil para empresas e pessoas físicas." },
  { name: "Maria Oliveira", service: "Advocacia", summary: "Direito civil e família." },
  { name: "Carlos Santos", service: "Manutenção Residencial", summary: "Elétrica, hidráulica e pequenos reparos." },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-4 text-4xl font-bold">Serviços Profissionais</h1>
    <p class="mb-10 max-w-2xl opacity-70">
      Promovemos a cooperação entre os membros, facilitando o contato para serviços profissionais.
    </p>
    <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="item in services" :key="item.name" class="card bg-card shadow-sm">
        <div class="card-body">
          <div class="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">
            <Briefcase class="h-6 w-6 text-accent" />
          </div>
          <h2 class="card-title">{{ item.service }}</h2>
          <p class="text-sm font-medium opacity-70">{{ item.name }}</p>
          <p class="opacity-70">{{ item.summary }}</p>
          <button class="btn btn-outline btn-accent btn-sm mt-2 gap-2"><Mail class="h-4 w-4" /> Entrar em contato</button>
        </div>
      </div>
    </div>
  </div>
</template>
