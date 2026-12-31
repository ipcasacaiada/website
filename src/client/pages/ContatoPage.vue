<script setup lang="ts">
import { Globe, Instagram, MapPin, Youtube } from "lucide-vue-next";
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12 md:px-8">
    <h1 class="mb-10 text-4xl font-bold">Contato</h1>
    <div class="grid gap-10 lg:grid-cols-2">
      <div>
        <h2 class="mb-4 text-2xl font-bold">Envie uma mensagem</h2>
        <p class="mb-6 text-sm opacity-70">
          Para solicitações acompanhadas pelo portal, entre na sua conta e abra uma solicitação.
        </p>
        <form class="space-y-4" @submit.prevent>
          <label class="form-control w-full">
            <span class="label-text">Nome completo</span>
            <input class="input input-bordered w-full" placeholder="Seu nome" />
          </label>
          <label class="form-control w-full">
            <span class="label-text">E-mail</span>
            <input type="email" class="input input-bordered w-full" placeholder="seu@email.com" />
          </label>
          <label class="form-control w-full">
            <span class="label-text">Mensagem</span>
            <textarea class="textarea textarea-bordered min-h-32" placeholder="Escreva sua mensagem..."></textarea>
          </label>
          <button type="submit" class="btn btn-accent" disabled>Enviar mensagem</button>
        </form>
      </div>

      <div class="space-y-8">
        <section>
          <h2 class="mb-3 flex items-center gap-2 text-2xl font-bold"><MapPin class="h-5 w-5 text-accent" /> Localização</h2>
          <p class="opacity-70">
            Rua Alcina Coelho de Carvalho, 700, Casa Caiada<br />
            Olinda, PE · CEP 53.130-400
          </p>
        </section>
        <section>
          <h2 class="mb-3 flex items-center gap-2 text-2xl font-bold"><Globe class="h-5 w-5 text-accent" /> Redes Sociais</h2>
          <div class="flex gap-3">
            <a href="#" class="btn btn-outline btn-sm gap-2"><Instagram class="h-4 w-4" /> Instagram</a>
            <a href="#" class="btn btn-outline btn-sm gap-2"><Youtube class="h-4 w-4" /> YouTube</a>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
