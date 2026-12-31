<script setup lang="ts">
import { Calendar, Download, Eye, FileText } from "lucide-vue-next";

const previous = ["18 de Maio de 2026", "11 de Maio de 2026", "04 de Maio de 2026", "27 de Abril de 2026"];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-10 text-4xl font-bold">Boletins</h1>
    <div class="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
      <div class="card bg-card shadow-sm">
        <div class="card-body">
          <FileText class="mx-auto h-16 w-16 text-accent opacity-50" />
          <h2 class="card-title text-2xl">Edição Atual</h2>
          <p class="opacity-70">Boletim Dominical · 25 de Maio de 2026</p>
          <div class="mt-4 flex gap-3">
            <button class="btn btn-accent gap-2"><Eye class="h-4 w-4" /> Visualizar</button>
            <button class="btn btn-outline gap-2"><Download class="h-4 w-4" /> Baixar PDF</button>
          </div>
          <div class="mt-4 flex min-h-64 items-center justify-center rounded-xl border-2 border-dashed border-border p-8 text-center opacity-60">
            [Visualizador do boletim em PDF]
          </div>
        </div>
      </div>
      <div>
        <h2 class="mb-4 flex items-center gap-2 text-2xl font-bold"><Calendar class="h-5 w-5 text-accent" /> Arquivo</h2>
        <div class="space-y-2">
          <button v-for="date in previous" :key="date" class="btn btn-ghost w-full justify-between border border-border">
            {{ date }} <Download class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
