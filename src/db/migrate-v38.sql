-- v38: supplement listesinde "B Kompleks" ürününün adı "Vitamin B Complex" oldu (içerik Nature's Supreme Vitamin B Complex
-- etiketinden). Kayıtlı supplement planlarındaki kalemler yeni ada çevrilir; miktar, birim, zaman ve diğer alanlar değişmez.
UPDATE plans p
   SET data = jsonb_set(p.data, '{items}', (
         SELECT jsonb_agg(CASE WHEN it->>'name' = 'B Kompleks' THEN jsonb_set(it, '{name}', '"Vitamin B Complex"') ELSE it END ORDER BY ord)
           FROM jsonb_array_elements(p.data->'items') WITH ORDINALITY AS t(it, ord)))
 WHERE p.kind = 'supplement'
   AND jsonb_typeof(p.data->'items') = 'array'
   AND p.data->'items' @> '[{"name": "B Kompleks"}]';
