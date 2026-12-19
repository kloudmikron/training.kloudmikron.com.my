-- Flash cards: services the user left out of study (decision 0025). JSON array of service
-- names; '[]' means every service is in. Additive: existing rows get the default.
ALTER TABLE user_settings ADD COLUMN excluded_services TEXT NOT NULL DEFAULT '[]';
