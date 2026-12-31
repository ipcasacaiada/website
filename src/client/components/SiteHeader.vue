<script setup lang="ts">
import { Menu, X } from "lucide-vue-next";
import { ref } from "vue";
import { useRouter } from "vue-router";
import { auth, signOut } from "../auth";
import Brand from "./Brand.vue";

const router = useRouter();
const menuOpen = ref(false);

const links = [
  { label: "Devocionais", to: "/devocionais" },
  { label: "Igreja", to: "/nossa-igreja" },
  { label: "Agenda", to: "/agenda" },
  { label: "Boletins", to: "/boletins" },
  { label: "Ministérios", to: "/ministerios" },
  { label: "Liderança", to: "/lideranca" },
  { label: "Pequenos Grupos", to: "/pequenos-grupos" },
  { label: "Missões", to: "/missoes" },
  { label: "FAQ", to: "/faq" },
];

async function logout() {
  await signOut();
  menuOpen.value = false;
  await router.push("/");
}
</script>

<template>
  <header class="sticky top-0 z-[100] border-b border-border/60 bg-white/95 text-navy backdrop-blur-md [--ring:var(--navy)]">
    <div class="mx-auto flex w-full max-w-7xl min-w-0 items-center justify-between gap-4 overflow-x-clip px-4 py-3 md:px-8">
      <RouterLink
        to="/"
        class="shrink-0 rounded-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
        @click="menuOpen = false"
      >
        <Brand layout="responsive" class="w-[76px] sm:w-44 xl:w-48" />
      </RouterLink>

      <nav class="hidden min-w-0 flex-1 items-center justify-end gap-2 xl:flex">
        <RouterLink
          v-for="item in links"
          :key="item.to"
          :to="item.to"
          class="whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium text-navy/85 transition-colors hover:bg-sand/35 hover:text-navy"
          active-class="bg-sand/35 text-navy"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="ml-auto flex shrink-0 items-center gap-3">
        <div class="hidden h-6 w-px bg-border/60 xl:block" />

        <div class="hidden items-center gap-2 sm:flex">
          <template v-if="auth.user">
            <RouterLink
              to="/dashboard"
              class="inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium text-navy/85 transition-colors hover:bg-sand/35 hover:text-navy"
            >
              Meu Portal
            </RouterLink>
            <button
              class="inline-flex h-9 items-center justify-center rounded-md border border-navy/20 bg-white px-3 text-sm font-medium text-navy transition-colors hover:bg-navy hover:text-white"
              @click="logout"
            >
              Sair
            </button>
          </template>
          <template v-else>
            <RouterLink
              to="/login"
              class="inline-flex h-9 items-center justify-center rounded-md bg-sand px-4 text-sm font-semibold text-navy shadow-sm transition-colors hover:bg-sand/80"
            >
              Entrar
            </RouterLink>
          </template>
        </div>

        <button
          type="button"
          class="rounded-md p-2 text-navy transition-colors hover:bg-sand/35 xl:hidden"
          aria-label="Menu"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" class="h-6 w-6" />
          <Menu v-else class="h-6 w-6" />
        </button>
      </div>
    </div>

    <div v-if="menuOpen" class="fixed inset-0 z-[10000] h-dvh w-full bg-white text-navy xl:hidden">
      <div class="flex h-full w-full flex-col">
        <div class="flex items-center justify-between border-b border-border px-4 py-3">
          <Brand layout="compact" class="w-[76px]" />
          <button
            type="button"
            class="rounded-md p-2 text-navy hover:bg-sand/35"
            aria-label="Fechar menu"
            @click="menuOpen = false"
          >
            <X class="h-8 w-8" />
          </button>
        </div>

        <nav class="flex-1 overflow-y-auto px-6 py-8">
          <div class="flex flex-col space-y-6">
            <RouterLink
              v-for="item in links"
              :key="item.to"
              :to="item.to"
              class="text-2xl font-bold text-navy active:underline"
              @click="menuOpen = false"
            >
              {{ item.label }}
            </RouterLink>
          </div>

          <div class="mt-12 space-y-4 pb-10">
            <hr class="mb-8 border-border" />
            <template v-if="auth.user">
              <RouterLink
                to="/dashboard"
                class="block w-full rounded-lg bg-navy py-4 text-center font-bold text-white"
                @click="menuOpen = false"
              >
                Meu Portal
              </RouterLink>
              <button class="block w-full py-4 text-center font-bold text-red-600" @click="logout">
                Sair
              </button>
            </template>
            <template v-else>
              <RouterLink
                to="/login"
                class="block w-full rounded-lg bg-sand py-4 text-center font-bold text-navy"
                @click="menuOpen = false"
              >
                Entrar
              </RouterLink>
            </template>
          </div>
        </nav>
      </div>
    </div>
  </header>
</template>
