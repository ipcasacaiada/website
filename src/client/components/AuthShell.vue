<script setup lang="ts">
import Brand from "./Brand.vue";
</script>

<template>
  <div class="grid min-h-screen md:grid-cols-2">
    <aside class="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white [--ring:var(--sand)] md:flex">
      <RouterLink to="/" class="w-fit rounded-sm">
        <Brand background="dark" class="w-44" />
      </RouterLink>

      <div>
        <Brand layout="seal" background="dark" decorative class="mb-8 w-40 opacity-70" />
        <blockquote class="font-serif text-2xl italic leading-snug">
          “Confia ao Senhor as tuas obras, e teus pensamentos serão estabelecidos.”
        </blockquote>
        <p class="mt-3 text-xs uppercase tracking-widest text-sand">Provérbios 16:3</p>
      </div>

      <p class="text-[11px] uppercase tracking-[0.25em] opacity-60">Soli · Deo · Gloria</p>
    </aside>

    <main class="flex items-center justify-center bg-background p-6 md:p-12">
      <div class="w-full max-w-sm">
        <RouterLink to="/" class="mb-8 inline-flex rounded-sm transition-opacity hover:opacity-90 md:hidden">
          <Brand layout="compact" class="w-[76px]" />
        </RouterLink>
        <slot />
      </div>
    </main>
  </div>
</template>
