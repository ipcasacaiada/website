import { createApp } from "vue";
import App from "./App.vue";
import { loadSession } from "./auth";
import { router } from "./router";
import "./styles.css";

await loadSession();

createApp(App).use(router).mount("#app");
