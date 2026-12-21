declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    BULLETINS_BUCKET?: R2Bucket;
    EDITORIAL_MFA_ENCRYPTION_KEY?: string;
    RESEND_API_KEY: string;
    EMAIL_FROM: string;
  }
}
