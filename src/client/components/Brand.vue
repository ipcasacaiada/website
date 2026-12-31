<script setup lang="ts">
defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    layout?: "horizontal" | "compact" | "seal" | "responsive";
    background?: "light" | "dark";
    decorative?: boolean;
  }>(),
  { layout: "horizontal", background: "light", decorative: false },
);

const artwork = {
  horizontal: {
    light: "/brand/ipcc-horizontal.svg",
    dark: "/brand/ipcc-horizontal-escura.svg",
    width: 271,
    height: 102,
  },
  compact: {
    light: "/brand/ipcc-compacta.svg",
    dark: "/brand/ipcc-compacta-escura.svg",
    width: 102,
    height: 73,
  },
  seal: {
    light: "/brand/ipcc-selo.svg",
    dark: "/brand/ipcc-selo-escuro.svg",
    width: 107,
    height: 111,
  },
} as const;

const asset = artwork[props.layout === "responsive" ? "horizontal" : props.layout];
const image = asset[props.background];
const compact = artwork.compact;
</script>

<template>
  <picture v-if="layout === 'responsive'">
    <source
      media="(width < 640px)"
      :srcset="compact[background]"
      :width="compact.width"
      :height="compact.height"
    />
    <img
      v-bind="$attrs"
      :src="image"
      :alt="decorative ? '' : 'Igreja Presbiteriana de Casa Caiada'"
      :width="asset.width"
      :height="asset.height"
      class="block h-auto max-w-full"
    />
  </picture>
  <img
    v-else
    v-bind="$attrs"
    :src="image"
    :alt="decorative ? '' : 'Igreja Presbiteriana de Casa Caiada'"
    :width="asset.width"
    :height="asset.height"
    class="block h-auto max-w-full"
  />
</template>
