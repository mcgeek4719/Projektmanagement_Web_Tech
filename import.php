<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Run this importer from the command line.\n");
}

require_once __DIR__ . '/config.php';

const COLUMN_ALIASES = [
    'OBJECTID_1' => 'OBJECTID',
    'UIDENTSTLA' => 'UIDENTSTLAE',
    'LICHT' => 'ULICHTVERH',
    'ISTSONSTIG' => 'ISTSONSTIGE',
    'ISTSTRASSE' => 'USTRZUSTAND',
    'STRZUSTAND' => 'USTRZUSTAND',
    'ISTSTRASSENZUSTAND' => 'USTRZUSTAND',
];

function canonicalColumn(string $name): string
{
    $name = strtoupper(trim($name));
    return COLUMN_ALIASES[$name] ?? $name;
}

function importCsvFiles(PDO $db): void
{
    $files = glob(__DIR__ . '/raw_data/*.csv') ?: [];
    sort($files, SORT_STRING);
    if (!$files) {
        throw new RuntimeException('No CSV files found in raw_data.');
    }

    $db->beginTransaction();
    try {
        $db->exec('DELETE FROM accidents');
        $db->exec('DELETE FROM accident_columns');
        $insertColumn = $db->prepare('INSERT IGNORE INTO accident_columns (name) VALUES (?)');
        $insertAccident = $db->prepare('INSERT INTO accidents (source, year, data) VALUES (?, ?, ?)');

        foreach ($files as $file) {
            $handle = fopen($file, 'rb');
            if ($handle === false) {
                throw new RuntimeException('Could not open ' . basename($file));
            }
            try {
                $header = fgetcsv($handle, 0, ';', '"', '');
                if (!$header) {
                    throw new RuntimeException('Missing header in ' . basename($file));
                }
                $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
                $names = array_map('canonicalColumn', $header);
                if (!in_array('UJAHR', $names, true)) {
                    throw new RuntimeException('Missing UJAHR column in ' . basename($file));
                }
                if (count(array_unique($names)) !== count($names)) {
                    throw new RuntimeException('Duplicate normalized column in ' . basename($file));
                }
                foreach ($names as $name) {
                    if ($name === '' || !preg_match('/^[A-Z0-9_]+$/', $name) || strlen($name) > 128) {
                        throw new RuntimeException('Invalid column in ' . basename($file));
                    }
                    $insertColumn->execute([$name]);
                }
                $yearIndex = array_search('UJAHR', $names, true);
                $line = 1;
                while (($row = fgetcsv($handle, 0, ';', '"', '')) !== false) {
                    $line++;
                    if (count($row) !== count($names) || in_array(null, $row, true)) {
                        throw new RuntimeException('Malformed row in ' . basename($file) . ' at line ' . $line);
                    }
                    if (!preg_match('/^[+-]?\d+$/', $row[$yearIndex])) {
                        throw new RuntimeException('Invalid UJAHR in ' . basename($file) . ' at line ' . $line);
                    }
                    $data = array_combine($names, $row);
                    $insertAccident->execute([
                        basename($file),
                        (int) $row[$yearIndex],
                        json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
                    ]);
                }
            } finally {
                fclose($handle);
            }
            fwrite(STDOUT, 'Imported ' . basename($file) . PHP_EOL);
        }
        $db->commit();
    } catch (Throwable $error) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        throw $error;
    }
}

try {
    importCsvFiles(database());
} catch (Throwable $error) {
    fwrite(STDERR, 'Import failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}