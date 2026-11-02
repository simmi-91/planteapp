CREATE TABLE `planteapp_climate_daily` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`location_id` varchar(36) NOT NULL,
	`date` date NOT NULL,
	`temp_min` decimal(4,1),
	`temp_max` decimal(4,1),
	`temp_avg` decimal(4,1),
	`humidity_min` int,
	`humidity_max` int,
	`humidity_avg` int,
	`source` enum('netatmo') NOT NULL DEFAULT 'netatmo',
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `planteapp_climate_daily_id` PRIMARY KEY(`id`),
	CONSTRAINT `climate_daily_location_date_uq` UNIQUE(`location_id`,`date`)
);
--> statement-breakpoint
CREATE TABLE `planteapp_netatmo_accounts` (
	`user_id` varchar(36) NOT NULL,
	`access_token_enc` text NOT NULL,
	`refresh_token_enc` text NOT NULL,
	`expires_at` datetime NOT NULL,
	`scope` varchar(255),
	`connected_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_sync_at` datetime,
	`last_error` text,
	CONSTRAINT `planteapp_netatmo_accounts_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `planteapp_locations` ADD `netatmo_module_id` varchar(20);--> statement-breakpoint
ALTER TABLE `planteapp_locations` ADD `netatmo_device_id` varchar(20);--> statement-breakpoint
ALTER TABLE `planteapp_climate_daily` ADD CONSTRAINT `planteapp_climate_daily_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_climate_daily` ADD CONSTRAINT `planteapp_climate_daily_location_id_planteapp_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `planteapp_locations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_netatmo_accounts` ADD CONSTRAINT `planteapp_netatmo_accounts_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;