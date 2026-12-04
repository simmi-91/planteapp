CREATE TABLE `planteapp_frost_forecasts` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`date` date NOT NULL,
	`min_temp` int NOT NULL,
	CONSTRAINT `planteapp_frost_forecasts_id` PRIMARY KEY(`id`),
	CONSTRAINT `frost_forecasts_user_date_uq` UNIQUE(`user_id`,`date`)
);
--> statement-breakpoint
ALTER TABLE `planteapp_schedules` ADD `skip_notice_from` date;--> statement-breakpoint
ALTER TABLE `planteapp_frost_forecasts` ADD CONSTRAINT `planteapp_frost_forecasts_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;