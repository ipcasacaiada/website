-- Only the public, published copy of the six institutional sections can be read.
SELECT slug, body
FROM content_items
WHERE kind = 'institutional_slot'
  AND slug IN ('apresentacao', 'missao', 'visao', 'valores', 'cremos_intro', 'historia_narrativa')
  AND status = 'published' AND visibility = 'public'
  AND julianday(published_at) <= julianday('now')
  AND typeof(body) = 'text' AND length(trim(body)) > 0
