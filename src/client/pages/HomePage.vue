<script setup lang="ts">
import {
  BookOpen,
  Church,
  Clock,
  FileText,
  Globe,
  Heart,
  MapPin,
  MessageCircle,
  Users,
} from "lucide-vue-next";
import Brand from "../components/Brand.vue";

const schedule = [
  { title: "Culto Matutino", day: "Domingo", time: "09h" },
  { title: "Escola Dominical", day: "Domingo", time: "10h30" },
  { title: "Culto Vespertino", day: "Domingo", time: "18h" },
  { title: "Oração e Estudo", day: "Quarta-feira", time: "20h" },
];

const sections = [
  {
    title: "Liderança",
    icon: Church,
    text: "Conheça o Conselho e a Junta Diaconal que zelam pelo rebanho e pela administração da IP Casa Caiada.",
    to: "/lideranca",
    action: "Ver liderança",
  },
  {
    title: "Ministérios",
    icon: Heart,
    text: "Servimos a Deus e ao próximo através de diversas áreas: música, ensino, ação social, recepção e cuidado.",
    to: "/ministerios",
    action: "Veja como servir",
  },
  {
    title: "Pequenos Grupos",
    icon: Users,
    text: "Nossos Pequenos Grupos são o coração da nossa vida em comunidade, onde estudamos a Palavra e cuidamos uns dos outros nos lares.",
    to: "/pequenos-grupos",
    action: "Encontre um grupo",
  },
  {
    title: "Missões",
    icon: Globe,
    text: "Cremos que a igreja é um agente missionário. Apoiamos projetos locais e globais para a expansão do Reino de Deus.",
    to: "/missoes",
    action: "Conheça nossos projetos",
  },
  {
    title: "Escola Dominical",
    icon: BookOpen,
    text: "Nossa Escola Dominical oferece classes para todas as idades, focadas no aprendizado bíblico e no crescimento espiritual.",
    to: "/edv",
    action: "Saiba mais",
  },
  {
    title: "Devocionais",
    icon: FileText,
    text: "Leia devocionais semanais e estudos pastorais preparados para edificação e caminhada cristã.",
    to: "/devocionais",
    action: "Ler devocionais",
  },
  {
    title: "Congregações",
    icon: MapPin,
    text: "Fazemos parte da Igreja Presbiteriana do Brasil (IPB), compartilhando a fé bíblica em nossa região.",
    to: "/congregacoes",
    action: "Ver locais",
  },
];

const mapsUrl =
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent("Rua Alcina Coelho de Carvalho, 700, Casa Caiada, Olinda - PE, 53130-400");
</script>

<template>
  <div class="bg-background">
    <!-- Hero -->
    <section class="relative overflow-hidden bg-navy text-white [--ring:var(--sand)]">
      <div
        aria-hidden
        class="absolute inset-0 opacity-[0.06]"
        style="background-image: radial-gradient(circle at 20% 20%, var(--sand) 0%, transparent 50%), radial-gradient(circle at 80% 80%, white 0%, transparent 50%)"
      />
      <div class="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:items-center md:px-8 md:py-24">
        <div>
          <p class="mb-4 font-serif text-xs uppercase tracking-[0.3em] text-sand">
            Igreja Presbiteriana de Casa Caiada
          </p>
          <h1 class="font-serif text-4xl font-bold leading-[1.05] md:text-6xl">
            Proclamando as insondáveis riquezas de Cristo
            <br />
            <span class="text-sand">em Olinda e no mundo.</span>
          </h1>
          <p class="mt-6 max-w-xl text-base leading-relaxed text-white/85 md:text-lg">
            Somos a Igreja Presbiteriana de Casa Caiada, uma comunidade que ama a Deus, serve ao
            próximo e vive a alegria do Evangelho.
          </p>
          <div class="mt-8 flex flex-wrap gap-4">
            <RouterLink
              to="/nossa-igreja"
              class="inline-flex h-11 items-center justify-center rounded-md bg-sand px-8 text-sm font-medium text-navy transition-colors hover:bg-sand/80"
            >
              Saiba mais sobre nós
            </RouterLink>
          </div>
        </div>

        <div class="hidden justify-center md:flex md:justify-center md:pr-8 lg:pr-16">
          <div class="relative">
            <div class="absolute inset-0 -m-6 rounded-full bg-sand/10 blur-2xl" />
            <Brand
              layout="seal"
              background="dark"
              decorative
              class="relative w-64 lg:w-72"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Horários e Endereço -->
    <section class="border-b border-border bg-card">
      <div class="mx-auto grid max-w-7xl md:grid-cols-2">
        <section class="border-b border-border p-8 md:border-b-0 md:border-r md:p-12">
          <div class="mb-6 flex items-center gap-2 text-accent">
            <Clock class="h-5 w-5" />
            <h2 class="font-serif text-2xl font-bold text-foreground">Programação Semanal</h2>
          </div>
          <ul class="space-y-4">
            <li
              v-for="item in schedule"
              :key="item.title"
              class="flex items-end justify-between gap-3 border-b border-border pb-2"
            >
              <div>
                <p class="font-bold">{{ item.title }}</p>
                <p class="text-sm text-muted-foreground">{{ item.day }}</p>
              </div>
              <p class="shrink-0 font-serif text-lg text-accent">{{ item.time }}</p>
            </li>
          </ul>
        </section>
        <div class="flex flex-col justify-between p-8 md:p-12">
          <div class="mb-6">
            <div class="mb-4 flex items-center gap-2 text-accent">
              <MapPin class="h-5 w-5" />
              <h2 class="font-serif text-2xl font-bold text-foreground">Localização</h2>
            </div>
            <p class="leading-relaxed text-muted-foreground">
              Rua Alcina Coelho de Carvalho, 700, Casa Caiada – Olinda – PE
              <br />
              CEP: 53.130-400
            </p>
          </div>
          <a
            :href="mapsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="w-fit font-medium text-primary underline underline-offset-4"
          >
            Ver endereço no Google Maps
          </a>
        </div>
      </div>
    </section>

    <!-- Próximos Encontros -->
    <section class="bg-background px-4 py-20 md:px-8">
      <div class="mx-auto max-w-7xl">
        <div class="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p class="mb-3 font-serif text-xs uppercase tracking-[0.3em] text-accent">Agenda</p>
            <h2 class="font-serif text-3xl font-bold text-primary md:text-4xl">
              Próximos Encontros
            </h2>
          </div>
          <RouterLink
            to="/agenda"
            class="inline-flex h-9 w-fit items-center justify-center rounded-md border border-accent px-4 text-sm font-medium text-accent transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            Ver agenda completa
          </RouterLink>
        </div>
        <p class="text-sm text-muted-foreground">Nenhum evento neste período.</p>
      </div>
    </section>

    <!-- Seções Institucionais -->
    <section class="bg-secondary/30 px-4 py-20 md:px-8">
      <div class="mx-auto grid max-w-7xl gap-12 md:grid-cols-2 lg:grid-cols-3">
        <div v-for="section in sections" :key="section.to" class="flex flex-col">
          <component :is="section.icon" class="mb-4 h-8 w-8 text-accent" />
          <h3 class="mb-3 font-serif text-2xl font-bold">{{ section.title }}</h3>
          <p class="mb-6 flex-grow leading-relaxed text-muted-foreground">{{ section.text }}</p>
          <RouterLink :to="section.to" class="group flex w-fit items-center gap-2 text-sm font-medium text-accent hover:underline">
            {{ section.action }}
            <span class="transition-transform group-hover:translate-x-1">→</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- Redes Sociais -->
    <section class="bg-primary px-4 py-16 text-primary-foreground md:px-8">
      <div class="mx-auto max-w-5xl text-center">
        <h2 class="mb-6 font-serif text-3xl font-bold">
          Acompanhe a IP Casa Caiada nas redes
        </h2>
        <p class="mx-auto mb-10 max-w-xl text-primary-foreground/70">
          Assista nossos cultos ao vivo pelo YouTube e acompanhe o dia a dia da igreja pelo
          Instagram.
        </p>
        <div class="flex justify-center gap-6">
          <a
            href="https://www.youtube.com/@ipcasacaiada"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex h-11 items-center justify-center rounded-md bg-red-600 px-8 text-sm font-medium text-white transition-colors hover:bg-red-700"
          >
            YouTube
          </a>
          <a
            href="https://www.instagram.com/ipcasacaiada/"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex h-11 items-center justify-center rounded-md bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] px-8 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Instagram
          </a>
        </div>
      </div>
    </section>

    <!-- Dízimos e Ofertas -->
    <section class="border-y border-border bg-card px-4 py-20 md:px-8">
      <div class="mx-auto max-w-3xl text-center">
        <Heart class="mx-auto mb-6 h-10 w-10 text-accent" />
        <h2 class="mb-4 font-serif text-3xl font-bold text-primary">Dízimos e Ofertas</h2>
        <p class="mb-8 leading-relaxed text-muted-foreground">
          “Cada um dê conforme determinou em seu coração, não com pesar ou por obrigação, pois
          Deus ama quem dá com alegria.”
        </p>
        <RouterLink
          to="/doacoes"
          class="inline-flex h-11 items-center justify-center rounded-md bg-accent px-8 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent/90"
        >
          Como contribuir
        </RouterLink>
      </div>
    </section>

    <!-- FAQ CTA -->
    <section class="bg-background px-4 py-16 text-center md:px-8">
      <div class="mx-auto max-w-xl">
        <MessageCircle class="mx-auto mb-4 h-10 w-10 text-accent" />
        <h3 class="mb-3 font-serif text-2xl font-bold">Dúvidas Frequentes</h3>
        <p class="mb-6 text-muted-foreground">
          Tem alguma pergunta sobre o funcionamento da igreja ou sobre como nos visitar?
        </p>
        <RouterLink
          to="/faq"
          class="inline-flex h-9 items-center justify-center rounded-md border border-accent px-4 text-sm font-medium text-accent transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          Ver perguntas frequentes
        </RouterLink>
      </div>
    </section>
  </div>
</template>
