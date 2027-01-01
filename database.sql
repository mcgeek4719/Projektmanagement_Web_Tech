CREATE DATABASE IF NOT EXISTS accidentdb
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE accidentdb;

CREATE TABLE IF NOT EXISTS accidents (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    source VARCHAR(255) NOT NULL,
    year INT NOT NULL,
    data LONGTEXT NOT NULL,
    PRIMARY KEY (id),
    KEY accidents_year_id (year, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accident_columns (
    name VARCHAR(128) NOT NULL,
    PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accident_filter_values (
    accident_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(128) NOT NULL,
    value_text VARCHAR(255) NOT NULL,
    numeric_value DECIMAL(65,30) NULL,
    PRIMARY KEY (accident_id, name, value_text),
    KEY accident_filter_text (name, value_text, accident_id),
    KEY accident_filter_number (name, numeric_value, accident_id),
    CONSTRAINT accident_filter_values_accident_fk
        FOREIGN KEY (accident_id) REFERENCES accidents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;