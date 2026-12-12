-- An editorial listing and the scoped leader grant refer to the same group id.
-- Project only the published fields intended for a visitor.
WITH listings AS (
  SELECT c.id, c.title AS name, c.summary,
         CASE WHEN json_valid(c.body) THEN c.body ELSE '{}' END AS details
    FROM content_items c
   WHERE c.kind = 'small_group_listing'
     AND c.visibility = 'public' AND c.status = 'published'
     AND julianday(c.published_at) <= julianday('now')
     AND length(trim(c.title)) > 0
     AND 1 = (
       SELECT count(*)
         FROM user_roles r
         JOIN profiles p ON p.id = r.user_id AND p.active = 1
         JOIN users u ON u.id = p.id AND u.active = 1
        WHERE r.scope_id = c.id AND r.scope_type = 'small_group'
          AND r.role = 'small_group_leader' AND r.active = 1
     )
)
SELECT name, summary,
       CASE WHEN json_type(details, '$.region') = 'text'
            THEN nullif(trim(json_extract(details, '$.region')), '') END AS region,
       CASE WHEN json_type(details, '$.schedule') = 'text'
            THEN nullif(trim(json_extract(details, '$.schedule')), '') END AS schedule,
       id
  FROM listings
 ORDER BY name COLLATE NOCASE, id
