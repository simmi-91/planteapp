CREATE TABLE `planteapp_events` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`plant_id` varchar(36) NOT NULL,
	`kind` enum('stell','milepæl') NOT NULL,
	`type` varchar(40) NOT NULL,
	`actions` json,
	`occurred_on` date NOT NULL,
	`date_precision` enum('day','month') NOT NULL DEFAULT 'day',
	`note` text,
	`fertilizer_id` varchar(36),
	`soil_was_dry` boolean,
	`changes` json,
	`source` enum('app','push','import') NOT NULL DEFAULT 'app',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_fertilizers` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`type` enum('granulat','flytende','annet') NOT NULL,
	`composition` enum('organisk','mineralsk','hjemmelaget'),
	`npk` varchar(40),
	`role` enum('hovednæring','biostimulant','jordforbedrer','supplement','kalsiumkilde'),
	`release_speed` enum('rask','langsom','svært langsom'),
	`min_interval_days` int,
	`frequency` text,
	`dose` text,
	`usage` text,
	`best_for` text,
	`avoid_for` text,
	`warnings` text,
	`quantity_note` text,
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `planteapp_fertilizers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_locations` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`is_outdoor` boolean NOT NULL DEFAULT false,
	`temp_summer_avg` decimal(4,1),
	`temp_winter_avg` decimal(4,1),
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_locations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_photos` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`plant_id` varchar(36) NOT NULL,
	`event_id` varchar(36),
	`taken_on` date NOT NULL,
	`file_base` varchar(120) NOT NULL,
	`width` int,
	`height` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_photos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_plants` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`common_name` varchar(160),
	`latin_name` varchar(160),
	`lifespan` enum('staude','ettårig'),
	`status` enum('aktiv','dvale') NOT NULL DEFAULT 'aktiv',
	`wake_up_on` date,
	`zone_id` varchar(36),
	`pot_id` varchar(36),
	`in_ground` boolean NOT NULL DEFAULT false,
	`pot_diameter_cm` int,
	`pot_material` varchar(20),
	`has_drainage` boolean,
	`soil` varchar(40),
	`cover_photo_id` varchar(36),
	`on_vacation` boolean NOT NULL DEFAULT false,
	`notes` text,
	`ai_plan` json,
	`legacy_json` json,
	`archived_at` datetime,
	`archive_note` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_plants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_pots` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`zone_id` varchar(36),
	`size_liters` decimal(6,1),
	`diameter_cm` int,
	`material` enum('plast','terrakotta','keramikk','tre','stoff','metall','glass','annet'),
	`has_drainage` boolean,
	`on_vacation` boolean NOT NULL DEFAULT false,
	CONSTRAINT `planteapp_pots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_push_subscriptions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`endpoint_hash` varchar(64) NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` varchar(255) NOT NULL,
	`auth` varchar(255) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_success_at` datetime,
	CONSTRAINT `planteapp_push_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `planteapp_push_subscriptions_endpoint_hash_unique` UNIQUE(`endpoint_hash`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_schedules` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`plant_id` varchar(36) NOT NULL,
	`task_type` enum('vanning','gjødsling','ompotting','hypping','sprøyting','beskjæring','rotering','rengjøring','vekk-opp','egen') NOT NULL,
	`custom_label` varchar(80) NOT NULL DEFAULT '',
	`interval_days` int,
	`seasonal_intervals` json,
	`due_on` date,
	`learned_factor` decimal(4,2) NOT NULL DEFAULT '1.00',
	`snoozed_until` date,
	`enabled` boolean NOT NULL DEFAULT true,
	CONSTRAINT `planteapp_schedules_id` PRIMARY KEY(`id`),
	CONSTRAINT `schedules_plant_type_uq` UNIQUE(`plant_id`,`task_type`,`custom_label`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_sessions` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `planteapp_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_temp_adjustments` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`plant_id` varchar(36) NOT NULL,
	`event_id` varchar(36),
	`task_type` enum('vanning','gjødsling','ompotting','hypping','sprøyting','beskjæring','rotering','rengjøring','vekk-opp','egen') NOT NULL,
	`factor` decimal(4,2) NOT NULL,
	`reason` varchar(255) NOT NULL,
	`ends_on` date NOT NULL,
	CONSTRAINT `planteapp_temp_adjustments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_user_settings` (
	`user_id` varchar(36) NOT NULL,
	`handedness` enum('left','right') NOT NULL DEFAULT 'right',
	`city` varchar(120),
	`latitude` decimal(8,5),
	`longitude` decimal(8,5),
	`timezone` varchar(64) NOT NULL DEFAULT 'Europe/Oslo',
	`notify_time` varchar(5) NOT NULL DEFAULT '08:00',
	`default_snooze_days` int NOT NULL DEFAULT 2,
	`default_fertilizer_id` varchar(36),
	CONSTRAINT `planteapp_user_settings_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_users` (
	`id` varchar(36) NOT NULL,
	`google_sub` varchar(64),
	`email` varchar(255) NOT NULL,
	`name` varchar(255),
	`avatar_url` varchar(1024),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `planteapp_users_google_sub_unique` UNIQUE(`google_sub`),
	CONSTRAINT `planteapp_users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_zones` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`location_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`light_level` enum('mørkt','skygge','indirekte','sol'),
	`window_direction` enum('N','NØ','Ø','SØ','S','SV','V','NV'),
	`distance_to_window_cm` int,
	`lux_summer` int,
	`lux_winter` int,
	`humidity` enum('lav','normal','høy'),
	`is_rain_exposed` boolean NOT NULL DEFAULT false,
	`has_grow_light` boolean NOT NULL DEFAULT false,
	`grow_light_hours` int,
	`has_heat_mat` boolean NOT NULL DEFAULT false,
	`near_heat_source` boolean NOT NULL DEFAULT false,
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `planteapp_zones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `planteapp_events` ADD CONSTRAINT `planteapp_events_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_events` ADD CONSTRAINT `planteapp_events_plant_id_planteapp_plants_id_fk` FOREIGN KEY (`plant_id`) REFERENCES `planteapp_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_fertilizers` ADD CONSTRAINT `planteapp_fertilizers_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_locations` ADD CONSTRAINT `planteapp_locations_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_photos` ADD CONSTRAINT `planteapp_photos_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_photos` ADD CONSTRAINT `planteapp_photos_plant_id_planteapp_plants_id_fk` FOREIGN KEY (`plant_id`) REFERENCES `planteapp_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_plants` ADD CONSTRAINT `planteapp_plants_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_plants` ADD CONSTRAINT `planteapp_plants_zone_id_planteapp_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `planteapp_zones`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_plants` ADD CONSTRAINT `planteapp_plants_pot_id_planteapp_pots_id_fk` FOREIGN KEY (`pot_id`) REFERENCES `planteapp_pots`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_pots` ADD CONSTRAINT `planteapp_pots_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_pots` ADD CONSTRAINT `planteapp_pots_zone_id_planteapp_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `planteapp_zones`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_push_subscriptions` ADD CONSTRAINT `planteapp_push_subscriptions_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_schedules` ADD CONSTRAINT `planteapp_schedules_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_schedules` ADD CONSTRAINT `planteapp_schedules_plant_id_planteapp_plants_id_fk` FOREIGN KEY (`plant_id`) REFERENCES `planteapp_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_sessions` ADD CONSTRAINT `planteapp_sessions_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_temp_adjustments` ADD CONSTRAINT `planteapp_temp_adjustments_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_temp_adjustments` ADD CONSTRAINT `planteapp_temp_adjustments_plant_id_planteapp_plants_id_fk` FOREIGN KEY (`plant_id`) REFERENCES `planteapp_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_user_settings` ADD CONSTRAINT `planteapp_user_settings_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_zones` ADD CONSTRAINT `planteapp_zones_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_zones` ADD CONSTRAINT `planteapp_zones_location_id_planteapp_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `planteapp_locations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `events_plant_type_idx` ON `planteapp_events` (`plant_id`,`type`,`occurred_on`);--> statement-breakpoint
CREATE INDEX `events_user_date_idx` ON `planteapp_events` (`user_id`,`occurred_on`);--> statement-breakpoint
CREATE INDEX `photos_plant_idx` ON `planteapp_photos` (`plant_id`,`taken_on`);--> statement-breakpoint
CREATE INDEX `plants_user_idx` ON `planteapp_plants` (`user_id`,`archived_at`);