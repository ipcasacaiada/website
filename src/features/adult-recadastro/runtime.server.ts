import { getRequestHeader } from "@tanstack/react-start/server";
import { readActiveSession } from "@/server/auth";
import { getDb } from "@/server/db";
import { createAdultRecadastroService } from "./service.server";

export function getAdultRecadastroService() {
  const expectedAccount = getRequestHeader("x-ipcc-recadastro-account");
  return createAdultRecadastroService({
    db: getDb(),
    readSession: async () => {
      const session = await readActiveSession();
      // A form can outlive its cookie when someone signs in from another tab.
      if (expectedAccount !== undefined && session?.userId !== expectedAccount) return null;
      return session;
    },
  });
}
