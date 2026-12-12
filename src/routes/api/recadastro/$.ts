import { createFileRoute } from "@tanstack/react-router";

const notFound = () =>
  new Response(null, {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

export const Route = createFileRoute("/api/recadastro/$")({
  server: {
    handlers: {
      ANY: notFound,
      HEAD: notFound,
    },
  },
});
