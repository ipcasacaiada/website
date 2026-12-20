declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    R2_MONITOR_ENABLED?: string;
    R2_ANALYTICS_ACCOUNT_ID?: string;
    R2_ANALYTICS_TOKEN?: string;
    R2_ALERT_RECIPIENTS?: string;
    BULLETINS_BUCKET?: R2Bucket;
    EDITORIAL_MFA_ENCRYPTION_KEY?: string;
    RESEND_API_KEY: string;
    EMAIL_FROM: string;
  }
}
