<script setup lang="ts">
import { ChevronRight, Download, Eye, Globe, History, MapPin, Shield, Target } from "lucide-vue-next";

const sections = [
  { id: "missao", title: "Missão e Visão", icon: Target },
  { id: "cremos", title: "O Que Cremos", icon: Shield },
  { id: "missoes", title: "Missões", icon: Globe },
  { id: "congregacoes", title: "Congregações", icon: MapPin },
  { id: "historia", title: "Nossa História", icon: History },
];
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-6 text-4xl font-bold">Nossa Igreja</h1>
    <p class="mb-12 max-w-3xl text-lg leading-relaxed opacity-70">
      A Igreja Presbiteriana de Casa Caiada é uma comunidade cristã herdeira da Reforma
      Protestante, comprometida com a soberania de Deus, a autoridade das Escrituras e a
      proclamação do Evangelho em Olinda.
    </p>

    <div class="mb-16 flex flex-wrap gap-4 border-b border-border pb-6">
      <a
        v-for="section in sections"
        :key="section.id"
        :href="`#${section.id}`"
        class="flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium transition-all hover:border-accent hover:text-accent"
      >
        <component :is="section.icon" class="h-4 w-4" />
        {{ section.title }}
      </a>
    </div>

    <section id="missao" class="mb-16 scroll-mt-24">
      <h2 class="mb-6 text-3xl font-bold">Missão, Visão e Valores</h2>
      <div class="grid gap-6 md:grid-cols-3">
        <div class="card bg-card shadow-sm">
          <div class="card-body">
            <h3 class="card-title text-accent">Missão</h3>
            <p class="opacity-70">
              Glorificar a Deus através da adoração reverente, pregação fiel da Sua Palavra e o
              cuidado com o próximo.
            </p>
          </div>
        </div>
        <div class="card bg-card shadow-sm">
          <div class="card-body">
            <h3 class="card-title text-accent">Visão</h3>
            <p class="opacity-70">
              Ser uma igreja de referência na sã doutrina e no amor fraterno, impactando a cidade
              com o Evangelho de Cristo.
            </p>
          </div>
        </div>
        <div class="card bg-card shadow-sm">
          <div class="card-body">
            <h3 class="card-title text-accent">Valores</h3>
            <ul class="list-disc space-y-1 pl-5 opacity-70">
              <li v-for="value in ['Soberania de Deus', 'Supremacia das Escrituras', 'Culto racional', 'Zelo doutrinário']" :key="value" class="flex items-center gap-2">
                <ChevronRight class="h-4 w-4 text-accent" /> {{ value }}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section id="cremos" class="mb-16 scroll-mt-24">
      <h2 class="mb-4 text-3xl font-bold">O Que Cremos</h2>
      <p class="mb-8 max-w-3xl opacity-70">
        Cremos na Bíblia como única regra de fé e prática. Somos uma igreja confessional que
        subscreve integralmente os Símbolos de Fé de Westminster.
      </p>
      <div class="space-y-4">
        <div v-for="doc in ['Confissão de Fé', 'Catecismo Maior', 'Catecismo Menor']" :key="doc" class="card bg-card shadow-sm">
          <div class="card-body flex-row items-center justify-between gap-6">
            <div>
              <h3 class="card-title">{{ doc }}</h3>
              <p class="opacity-70">
                Documento confessional que resume o ensino bíblico adotado pelas igrejas
                presbiterianas.
              </p>
            </div>
            <div class="flex gap-3">
              <button class="btn btn-outline btn-sm gap-2"><Eye class="h-4 w-4" /> Visualizar</button>
              <button class="btn btn-outline btn-sm gap-2"><Download class="h-4 w-4" /> Baixar</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="historia" class="scroll-mt-24">
      <h2 class="mb-6 text-3xl font-bold">Nossa História</h2>
      <p class="mb-8 max-w-3xl opacity-70">
        A história da nossa igreja nasce do desejo de manter viva a fé reformada clássica em solo
        brasileiro, reunindo irmãos em torno da fidelidade às Escrituras e aos padrões de
        Westminster.
      </p>
      <ul class="timeline timeline-vertical timeline-compact">
        <li>
          <div class="timeline-middle">
            <div class="h-5 w-5 rounded-full bg-accent"></div>
          </div>
          <div class="timeline-end mb-8">
            <p class="font-bold">Fundação da Igreja</p>
            <p class="opacity-70">Um grupo de irmãos se reúne para formar uma igreja fiel aos padrões de Westminster.</p>
          </div>
          <hr class="bg-accent" />
        </li>
        <li>
          <hr class="bg-accent" />
          <div class="timeline-middle">
            <div class="h-5 w-5 rounded-full bg-accent"></div>
          </div>
          <div class="timeline-end">
            <p class="font-bold">Sede própria em Olinda</p>
            <p class="opacity-70">Pela graça de Deus, adquirimos e dedicamos o templo onde nos reunimos hoje.</p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
