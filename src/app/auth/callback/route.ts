import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const destination = request.nextUrl.clone();

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      destination.pathname = "/area-de-membros";
      destination.search = "";
      return NextResponse.redirect(destination);
    }
  }

  destination.pathname = "/entrar";
  destination.search = "erro=confirmacao";
  return NextResponse.redirect(destination);
}
