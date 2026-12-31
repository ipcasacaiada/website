<script setup lang="ts">
const faqs = [
  { q: "Qual o horário dos cultos?", a: "Domingos às 09h (matutino) e às 18h (vespertino). Às 10h30 temos a Escola Dominical para todas as idades." },
  { q: "Onde a igreja está localizada?", a: "Rua Alcina Coelho de Carvalho, 700, Casa Caiada, Olinda - PE." },
  { q: "Como posso me tornar membro?", a: "O processo envolve a classe de catecúmenos, profissão de fé e batismo, se necessário." },
  { q: "A igreja possui programação para crianças?", a: "Sim. Temos Escola Dominical infantil e cuidado com as crianças durante os cultos." },
  { q: "O que significa ser uma igreja Presbiteriana?", a: "Seguimos o governo presbiteriano, herdamos a fé da Reforma e zelamos pelos padrões confessionais de Westminster." },
];
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-12 md:px-8">
    <h1 class="mb-4 text-center text-4xl font-bold">Perguntas Frequentes</h1>
    <p class="mb-10 text-center opacity-70">Respostas para as principais dúvidas sobre nossa igreja.</p>
    <div class="space-y-2">
      <details v-for="faq in faqs" :key="faq.q" class="collapse collapse-arrow bg-card shadow-sm">
        <summary class="collapse-title font-serif text-lg font-bold">{{ faq.q }}</summary>
        <div class="collapse-content opacity-70">{{ faq.a }}</div>
      </details>
    </div>
    <div class="mt-10 text-center">
      <p class="mb-4 opacity-70">Ainda tem dúvidas?</p>
      <RouterLink to="/contato" class="btn btn-accent">Enviar uma mensagem</RouterLink>
    </div>
  </div>
</template>
