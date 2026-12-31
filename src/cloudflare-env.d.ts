declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    UPLOADS: R2Bucket;
    RESEND_API_KEY: string;
    EMAIL_FROM: string;
  }
}
