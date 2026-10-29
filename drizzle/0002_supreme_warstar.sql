ALTER TABLE `planteapp_schedules` MODIFY COLUMN `task_type` enum('vanning','gjødsling','ompotting','hypping','dusjing','sprøyting','beskjæring','rotering','rengjøring','vekk-opp','egen') NOT NULL;--> statement-breakpoint
ALTER TABLE `planteapp_temp_adjustments` MODIFY COLUMN `task_type` enum('vanning','gjødsling','ompotting','hypping','dusjing','sprøyting','beskjæring','rotering','rengjøring','vekk-opp','egen') NOT NULL;--> statement-breakpoint
-- Sprøyting fra v1 betydde dusjing med vann. Sprøyting brukes heretter bare til behandling.
UPDATE `planteapp_schedules` SET `task_type` = 'dusjing' WHERE `task_type` = 'sprøyting';--> statement-breakpoint
UPDATE `planteapp_temp_adjustments` SET `task_type` = 'dusjing' WHERE `task_type` = 'sprøyting';--> statement-breakpoint
UPDATE `planteapp_events` SET `type` = 'dusjing' WHERE `kind` = 'stell' AND `type` = 'sprøyting';--> statement-breakpoint
-- v1-planen la dusjing på nesten alle planter. Slå det av for arter som klarer seg i vanlig inneluft.
UPDATE `planteapp_schedules` s JOIN `planteapp_plants` p ON p.`id` = s.`plant_id`
SET s.`enabled` = false
WHERE s.`task_type` = 'dusjing' AND p.`latin_name` IN (
  'Hydrangea macrophylla', 'Epipremnum aureum', 'Chlorophytum comosum', 'Pilea peperomioides',
  'Tradescantia spathacea ''Tricolor''', 'Persea americana', 'Mentha spicata var. crispa'
);
