-- v1 viste commonName som navn («Gullranke hvit porselen potte»), mens name var arten («Gullranke»).
-- Importen la dem omvendt. Her byttes de for importerte planter som ikke er endret i v2:
--   name       = v1-visningsnavnet
--   common_name = arten fra v1 (tom når den bare er likt visningsnavnet)
UPDATE `planteapp_plants`
SET
  `common_name` = CASE
    WHEN LOWER(JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.name'))) =
         LOWER(COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.commonName')), ''), JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.name'))))
      THEN NULL
    ELSE JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.name'))
  END,
  `name` = COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.commonName')), ''), JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.name')))
WHERE `legacy_json` IS NOT NULL
  AND `name` = JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.name'))
  AND `common_name` <=> NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`legacy_json`, '$.commonName')), '');
