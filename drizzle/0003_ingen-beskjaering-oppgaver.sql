-- Beskjæring skal ikke være en oppgave. Planene fra v1 slås av; registrerte beskjæringer blir stående i loggen.
UPDATE `planteapp_schedules` SET `enabled` = false WHERE `task_type` = 'beskjæring';
