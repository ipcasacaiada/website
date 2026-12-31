<script setup lang="ts">
import { Instagram, Youtube } from "lucide-vue-next";
import Brand from "./Brand.vue";

const mapsUrl =
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent("Rua Alcina Coelho de Carvalho, 700, Casa Caiada, Olinda - PE, 53130-400");
</script>

<template>
  <footer id="contato" class="mt-24 border-t border-sidebar-border bg-navy text-white [--ring:var(--sand)]">
    <div class="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-3 md:px-8">
      <div class="flex flex-col gap-4">
        <Brand background="dark" class="w-48" />
        <p class="max-w-xs text-sm leading-relaxed opacity-80">
          Uma igreja que ama a Deus, serve ao próximo e vive a alegria do Evangelho em Olinda.
        </p>
      </div>

      <div>
        <h3 class="mb-4 font-serif text-sm uppercase tracking-widest text-sand">Links Rápidos</h3>
        <ul class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8em),1fr))] gap-x-4 gap-y-2 text-sm opacity-80">
          <li><RouterLink to="/nossa-igreja" class="hover:text-sand">Nossa Igreja</RouterLink></li>
          <li><RouterLink to="/devocionais" class="hover:text-sand">Devocionais</RouterLink></li>
          <li><RouterLink to="/agenda" class="hover:text-sand">Agenda</RouterLink></li>
          <li><RouterLink to="/ministerios" class="hover:text-sand">Ministérios</RouterLink></li>
          <li><RouterLink to="/pequenos-grupos" class="hover:text-sand">Pequenos Grupos</RouterLink></li>
          <li>
            <RouterLink to="/doacoes" class="font-medium text-sand hover:text-white">
              Dízimos e Ofertas
            </RouterLink>
          </li>
          <li><RouterLink to="/contato" class="hover:text-sand">Contato</RouterLink></li>
          <li><RouterLink to="/faq" class="hover:text-sand">Perguntas frequentes</RouterLink></li>
        </ul>
      </div>

      <div>
        <h3 class="mb-4 font-serif text-sm uppercase tracking-widest text-sand">Programação</h3>
        <ul class="space-y-4 text-sm opacity-80">
          <li class="flex justify-between gap-2"><span>Culto Matutino (Domingo)</span><span class="shrink-0">09h</span></li>
          <li class="flex justify-between gap-2"><span>Escola Dominical (Domingo)</span><span class="shrink-0">10h30</span></li>
          <li class="flex justify-between gap-2"><span>Culto Vespertino (Domingo)</span><span class="shrink-0">18h</span></li>
          <li class="flex justify-between gap-2"><span>Oração e Estudo (Quarta-feira)</span><span class="shrink-0">20h</span></li>
          <li class="mt-4 border-t border-sidebar-border/40 pt-4">
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wider text-sand">Contato</p>
            <RouterLink to="/contato" class="text-xs hover:text-sand">Fale conosco</RouterLink>
            <p class="mt-1 text-xs">CNPJ: 24.163.628/0001-76</p>
          </li>
        </ul>
        <div class="mt-6 flex gap-4">
          <a href="https://www.instagram.com/ipcasacaiada/" target="_blank" rel="noopener noreferrer" class="opacity-70 hover:opacity-100" aria-label="Instagram">
            <Instagram class="h-5 w-5" />
          </a>
          <a href="https://www.youtube.com/@ipcasacaiada" target="_blank" rel="noopener noreferrer" class="opacity-70 hover:opacity-100" aria-label="YouTube">
            <Youtube class="h-5 w-5" />
          </a>
        </div>
      </div>
    </div>
    <div class="mx-auto max-w-7xl px-4 pb-10 md:px-8">
      <div class="rounded-lg bg-sidebar-accent/30 p-4 text-center">
        <p class="text-sm opacity-80">
          <span class="font-bold">Como chegar:</span> Rua Alcina Coelho de Carvalho, 700 - Olinda/PE ·
          <a :href="mapsUrl" target="_blank" rel="noopener noreferrer" class="ml-2 text-sand underline decoration-sand/60 hover:decoration-sand">
            Ver endereço no Google Maps
          </a>
        </p>
      </div>
    </div>
    <div class="border-t border-sidebar-border/40 py-5 text-center text-xs opacity-60">
      © {{ new Date().getFullYear() }} Igreja Presbiteriana de Casa Caiada · Soli Deo Gloria
    </div>
  </footer>
</template>
