import { createFileRoute } from "@tanstack/react-router";

const emptyNotFound = () =>
  new Response(null, {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Length": "0",
    },
  });

export const Route = createFileRoute("/cms-files/$")({
  server: {
    handlers: {
      ANY: emptyNotFound,
      HEAD: emptyNotFound,
    },
  },
});
