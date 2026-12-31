<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import SiteFooter from "./components/SiteFooter.vue";
import SiteHeader from "./components/SiteHeader.vue";

const route = useRoute();
const hideChrome = computed(() => Boolean(route.meta.hideChrome));
</script>

<template>
  <div class="flex min-h-screen flex-col bg-background">
    <SiteHeader v-if="!hideChrome" />
    <main class="flex-1">
      <RouterView />
    </main>
    <SiteFooter v-if="!hideChrome" />
  </div>
</template>
