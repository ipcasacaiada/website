import type { HomePublications } from "./public-entry";

interface PublishedRow {
  id: string;
  kind: "home_banner" | "home_highlight" | "home_notice" | "home_live";
  title: string;
  summary: string | null;
  body: string;
}

export async function readHomePublications(db: D1Database): Promise<HomePublications | null> {
  try {
    const { results } = await db
      .prepare(
        `
      WITH published AS (
        SELECT id, kind, title, summary, body,
          row_number() OVER (PARTITION BY kind ORDER BY published_at DESC, id) AS position
        FROM content_items
        WHERE kind IN ('home_banner', 'home_highlight', 'home_notice', 'home_live')
          AND status = 'published' AND visibility = 'public'
          AND julianday(published_at) <= julianday('now') AND length(trim(body)) > 0
      )
      SELECT id, kind, title, summary, body FROM published
      WHERE position <= CASE WHEN kind = 'home_notice' THEN 12 ELSE 1 END
      ORDER BY kind, position
    `,
      )
      .all<PublishedRow>();
    const home: HomePublications = { banner: null, notice: null, notices: [], live: null };
    for (const { id, kind, title, summary, body } of results) {
      switch (kind) {
        case "home_banner":
          home.banner = { title, body };
          break;
        case "home_highlight":
          home.notice = { title, body };
          break;
        case "home_notice":
          home.notices.push({ id, title, body, label: summary });
          break;
        case "home_live":
          if (/^[a-zA-Z0-9_-]{11}$/.test(body)) {
            home.live = {
              title,
              description: summary,
              url: `https://www.youtube.com/watch?v=${body}`,
            };
          }
          break;
      }
    }
    return home;
  } catch {
    return null;
  }
}
