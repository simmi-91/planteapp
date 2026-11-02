CREATE TABLE `planteapp_suggestion_dismissals` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`plant_id` varchar(36) NOT NULL,
	`kind` enum('dvale','arkiver','vekk') NOT NULL,
	`until` date NOT NULL,
	CONSTRAINT `planteapp_suggestion_dismissals_id` PRIMARY KEY(`id`),
	CONSTRAINT `suggestion_dismissals_plant_kind_uq` UNIQUE(`plant_id`,`kind`)
);
--> statement-breakpoint
ALTER TABLE `planteapp_suggestion_dismissals` ADD CONSTRAINT `planteapp_suggestion_dismissals_user_id_planteapp_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `planteapp_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planteapp_suggestion_dismissals` ADD CONSTRAINT `planteapp_suggestion_dismissals_plant_id_planteapp_plants_id_fk` FOREIGN KEY (`plant_id`) REFERENCES `planteapp_plants`(`id`) ON DELETE cascade ON UPDATE no action;