<script setup lang="ts">
import { Clock, MapPin, Phone, User } from "lucide-vue-next";

const congregations = [
  { name: "Congregação Leste", address: "Rua das Flores, 456", leader: "Ev. Nome do Evangelista", services: ["Domingo · 18h", "Quarta · 19h30"] },
  { name: "Congregação Norte", address: "Av. Principal, 789", leader: "Presb. Nome do Responsável", services: ["Domingo · 09h", "Sexta · 20h"] },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-4 flex items-center gap-3 text-4xl font-bold"><MapPin class="h-8 w-8 text-accent" /> Nossas Congregações</h1>
    <p class="mb-10 max-w-3xl opacity-70">
      Nossa igreja se expande através de frentes missionárias e congregações em diferentes regiões.
    </p>
    <div class="grid gap-6 md:grid-cols-2">
      <div v-for="item in congregations" :key="item.name" class="card bg-card shadow-sm">
        <div class="card-body">
          <h2 class="card-title">{{ item.name }}</h2>
          <p class="flex items-center gap-2 text-sm opacity-70"><MapPin class="h-4 w-4 text-accent" /> {{ item.address }}</p>
          <p class="flex items-center gap-2 text-sm"><User class="h-4 w-4 text-accent" /> {{ item.leader }}</p>
          <p class="flex items-center gap-2 text-sm"><Phone class="h-4 w-4 text-accent" /> (81) 0000-0000</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <span v-for="service in item.services" :key="service" class="badge badge-outline gap-1"><Clock class="h-3 w-3" /> {{ service }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
