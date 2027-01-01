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