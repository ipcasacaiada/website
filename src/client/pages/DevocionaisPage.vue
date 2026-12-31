<script setup lang="ts">
import { BookOpen } from "lucide-vue-next";

const devotions = [
  {
    title: "A confiança que descansa em Deus",
    date: "25 de maio de 2026",
    excerpt: "Confia ao Senhor as tuas obras, e teus pensamentos serão estabelecidos. — Provérbios 16:3",
  },
  {
    title: "Caminhando na luz da Palavra",
    date: "18 de maio de 2026",
    excerpt: "Lâmpada para os meus pés é a tua palavra e luz para o meu caminho. — Salmo 119:105",
  },
];
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 py-12 md:px-8">
    <h1 class="mb-4 flex items-center gap-3 text-4xl font-bold">
      <BookOpen class="h-8 w-8 text-accent" /> Devocionais
    </h1>
    <p class="mb-10 max-w-2xl text-muted-foreground">
      Leia devocionais semanais e estudos pastorais preparados para edificação e caminhada cristã.
    </p>
    <div class="space-y-4">
      <article v-for="item in devotions" :key="item.title" class="card bg-card shadow-sm">
        <div class="card-body">
          <span class="text-xs font-bold uppercase tracking-widest text-accent">{{ item.date }}</span>
          <h2 class="card-title font-serif text-2xl">{{ item.title }}</h2>
          <p class="text-muted-foreground">{{ item.excerpt }}</p>
        </div>
      </article>
    </div>
  </div>
</template>
