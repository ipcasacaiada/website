import server from "@tanstack/react-start/server-entry";
import { monitorR2 } from "./server/r2-monitor";

export default {
  fetch: server.fetch,
  async scheduled(event: ScheduledController, env: Cloudflare.Env) {
    if (env.R2_MONITOR_ENABLED === "true") await monitorR2(env, event.scheduledTime);
  },
};
