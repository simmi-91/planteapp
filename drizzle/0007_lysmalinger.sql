CREATE TABLE `planteapp_light_readings` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`zone_id` varchar(36) NOT NULL,
	`measured_at` datetime NOT NULL,
	`lux` int NOT NULL,
	`light_level` enum('mørkt','skygge','indirekte','sol') NOT NULL,
	`method` enum('exposure','luma') NOT NULL,
	`cloud_cover` int,
	`weather_symbol` varchar(40),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_light_readings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `planteapp_light_readings` ADD CONSTRAINT `planteapp_light_readings_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_light_readings` ADD CONSTRAINT `planteapp_light_readings_zone_id_planteapp_zones_id_fk` FOREIGN KEY (`zone_id`) REFERENCES `planteapp_zones`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `light_readings_zone_idx` ON `planteapp_light_readings` (`zone_id`,`measured_at`);