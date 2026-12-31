<script setup lang="ts">
import { Check, Copy, Heart, Landmark } from "lucide-vue-next";
import { ref } from "vue";

const copied = ref(false);
const pix = "24.163.628/0001-76";

async function copyPix() {
  await navigator.clipboard.writeText(pix);
  copied.value = true;
  setTimeout(() => (copied.value = false), 2000);
}
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 py-12 md:px-8">
    <Heart class="mx-auto mb-6 h-12 w-12 text-accent" />
    <h1 class="mb-4 text-center text-4xl font-bold">Dízimos e Ofertas</h1>
    <p class="mx-auto mb-12 max-w-2xl text-center opacity-70">
      A contribuição é um ato de adoração e gratidão a Deus pela Sua provisão.
    </p>

    <div class="card bg-card shadow-sm">
      <div class="card-body">
        <h2 class="card-title flex items-center gap-3 text-2xl"><Landmark class="h-6 w-6 text-accent" /> Dados para Contribuição</h2>
        <div class="rounded-xl bg-muted p-5">
          <p class="text-xs font-bold uppercase tracking-widest opacity-60">Chave PIX (CNPJ)</p>
          <div class="mt-2 flex items-center justify-between gap-4">
            <p class="font-serif text-2xl font-bold">{{ pix }}</p>
            <button class="btn btn-accent btn-sm gap-2" @click="copyPix">
              <Check v-if="copied" class="h-4 w-4" />
              <Copy v-else class="h-4 w-4" />
              {{ copied ? "Copiado" : "Copiar" }}
            </button>
          </div>
          <p class="mt-1 text-sm opacity-70">Igreja Presbiteriana de Casa Caiada</p>
        </div>
        <div class="rounded-xl bg-muted p-5 text-sm opacity-80">
          <p><strong>Banco:</strong> 001 - Banco do Brasil</p>
          <p><strong>Agência:</strong> 0000-0</p>
          <p><strong>Conta:</strong> 00000-0</p>
          <p class="mt-2"><strong>CNPJ:</strong> {{ pix }}</p>
        </div>
      </div>
    </div>

    <div class="mt-8 overflow-x-auto rounded-xl border border-border">
      <table class="table">
        <thead>
          <tr><th>Centavos</th><th>Destino da Oferta</th></tr>
        </thead>
        <tbody>
          <tr><td class="font-mono font-bold text-accent">,01</td><td>Dízimos</td></tr>
          <tr><td class="font-mono font-bold text-accent">,02</td><td>Ofertas de gratidão / gerais</td></tr>
          <tr><td class="font-mono font-bold text-accent">,03</td><td>Ofertas missionárias</td></tr>
          <tr><td class="font-mono font-bold text-accent">,04</td><td>Fundo de construção</td></tr>
          <tr><td class="font-mono font-bold text-accent">,05</td><td>Ação social / diaconia</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
