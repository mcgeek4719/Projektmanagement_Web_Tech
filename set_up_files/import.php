<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Run this importer from the command line.\n");
}

require_once dirname(__DIR__) . '/php_files/config.php';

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

function numericFilterValue(string $value): ?string
{
    $normalized = str_replace(',', '.', $value);
    if (!preg_match('/^[+-]?[0-9]+(?:[.][0-9]+)?$/', $normalized)) {
        return null;
    }
    $number = (float) $normalized;
    return is_finite($number) ? $normalized : null;
}

function systemMemoryBytes(): int
{
    if (PHP_OS_FAMILY === 'Windows') {
        if (!function_exists('shell_exec')) {
            throw new RuntimeException('Cannot detect system RAM: shell_exec is disabled.');
        }
        $output = shell_exec('powershell.exe -NoProfile -NonInteractive -Command "(Get-CimInstance -ClassName Win32_ComputerSystem).TotalPhysicalMemory"');
        if ($output === null || !preg_match('/^\s*(\d+)\s*$/', $output, $matches)) {
            throw new RuntimeException('Could not detect system RAM with Windows PowerShell.');
        }
        return (int) $matches[1];
    }

    if (is_readable('/proc/meminfo')) {
        $contents = file_get_contents('/proc/meminfo');
        if ($contents !== false && preg_match('/^MemTotal:\s+(\d+)\s+kB$/m', $contents, $matches)) {
            return (int) $matches[1] * 1024;
        }
    }

    throw new RuntimeException('Automatic InnoDB sizing is unsupported on this operating system.');
}

function tuneInnoDbBufferPool(PDO $db): void
{
    $mebibyte = 1024 * 1024;
    $minimum = 64 * $mebibyte;
    $maximum = 4 * $mebibyte * 1024;
    $recommended = intdiv(systemMemoryBytes(), 5);
    $target = intdiv(min($maximum, max($minimum, $recommended)), $mebibyte) * $mebibyte;

    $db->exec('SET GLOBAL innodb_buffer_pool_size = ' . $target);
    $actual = (int) $db->query('SELECT @@GLOBAL.innodb_buffer_pool_size')->fetchColumn();
    if ($actual < $target) {
        throw new RuntimeException('MariaDB could not apply the recommended InnoDB buffer pool size.');
    }
    fwrite(STDOUT, 'InnoDB buffer pool: ' . number_format($actual / $mebibyte) . ' MiB' . PHP_EOL);
    fflush(STDOUT);
}

function csvDataRowCount(string $file): int
{
    $handle = fopen($file, 'rb');
    if ($handle === false) {
        return 0;
    }
    fgetcsv($handle, 0, ';', '"', '');
    $count = 0;
    while (fgetcsv($handle, 0, ';', '"', '') !== false) {
        $count++;
    }
    fclose($handle);
    return $count;
}

function printFileProgress(string $fileName, int $completed, int $total, int $width = 40): void
{
    $percent = $total > 0 ? min(100, (int) floor(($completed / $total) * 100)) : 100;
    $filled = $total > 0 ? (int) floor(($completed / $total) * $width) : $width;
    $bar = str_repeat('#', $filled) . str_repeat('-', $width - $filled);
    fwrite(STDOUT, "\r{$fileName} [{$bar}] {$percent}% (" . number_format($completed) . '/' . number_format($total) . ')');
    if ($completed >= $total) {
        fwrite(STDOUT, PHP_EOL);
    }
    fflush(STDOUT);
}

function insertFilterValues(PDO $db, array &$batch): void
{
    if (!$batch) {
        return;
    }
    $chunks = array_chunk($batch, 2000);
    foreach ($chunks as $index => $chunk) {
        $placeholders = implode(',', array_fill(0, count($chunk), '(?, ?, ?, ?)'));
        $values = [];
        foreach ($chunk as [$accidentId, $name, $text, $numeric]) {
            array_push($values, $accidentId, $name, $text, $numeric);
        }
        fwrite(STDOUT, "\rWriting filter-index batch " . ($index + 1) . '/' . count($chunks)
            . ' (' . number_format(count($chunk)) . ' values)...');
        fflush(STDOUT);
        $db->prepare('INSERT INTO accident_filter_values (accident_id, name, value_text, numeric_value) VALUES ' . $placeholders)
            ->execute($values);
    }
    $batch = [];
    fwrite(STDOUT, "\r" . str_repeat(' ', 60) . "\r");
    fflush(STDOUT);
}

function updateFilterIndexes(PDO $db, bool $enabled): void
{
    $keys = array_fill_keys(
        array_column($db->query('SHOW INDEX FROM accident_filter_values')->fetchAll(), 'Key_name'),
        true
    );
    $changes = [];

    foreach ([
        'accident_filter_text' => 'KEY accident_filter_text (name, value_text, accident_id)',
        'accident_filter_number' => 'KEY accident_filter_number (name, numeric_value, accident_id)',
    ] as $name => $definition) {
        if ($enabled && !isset($keys[$name])) {
            $changes[] = 'ADD ' . $definition;
        } elseif (!$enabled && isset($keys[$name])) {
            $changes[] = 'DROP INDEX ' . $name;
        }
    }

    if ($changes) {
        $db->exec('ALTER TABLE accident_filter_values ' . implode(', ', $changes));
    }
}

function insertAccidents(PDO $db, array &$batch): int
{
    if (!$batch) {
        return 0;
    }
    $firstId = (int) $db->query('SELECT COALESCE(MAX(id), 0) + 1 FROM accidents')->fetchColumn();
    $placeholders = implode(',', array_fill(0, count($batch), '(?, ?, ?)'));
    $values = [];
    foreach ($batch as [$source, $year, $data]) {
        array_push($values, $source, $year, $data);
    }
    $db->prepare('INSERT INTO accidents (source, year, data) VALUES ' . $placeholders)
        ->execute($values);
    $batch = [];
    return $firstId;
}

function importCsvFiles(PDO $db): void
{
    $files = glob(dirname(__DIR__) . '/raw_data/*.csv') ?: [];
    sort($files, SORT_STRING);
    if (!$files) {
        throw new RuntimeException('No CSV files found in raw_data.');
    }

    tuneInnoDbBufferPool($db);
    $db->exec('SET SESSION lock_wait_timeout = 300');
    $db->exec('SET SESSION innodb_lock_wait_timeout = 300');
    updateFilterIndexes($db, false);
    try {
        $db->exec('SET foreign_key_checks = 0');
        $db->beginTransaction();
        try {
        fwrite(STDOUT, 'Clearing existing data...' . PHP_EOL);
        fflush(STDOUT);
        $db->exec('DELETE FROM accident_filter_values');
        $db->exec('DELETE FROM accidents');
        $db->exec('DELETE FROM accident_columns');
        fwrite(STDOUT, 'Starting CSV import...' . PHP_EOL);
        fflush(STDOUT);
        $insertColumn = $db->prepare('INSERT IGNORE INTO accident_columns (name) VALUES (?)');
        $accidentBatch = [];
        $filterBatch = [];

        foreach ($files as $file) {
            $handle = fopen($file, 'rb');
            if ($handle === false) {
                throw new RuntimeException('Could not open ' . basename($file));
            }
            $fileName = basename($file);
            $totalRows = csvDataRowCount($file);
            printFileProgress($fileName, 0, $totalRows);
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
                    $accidentBatch[] = [
                        basename($file),
                        (int) $row[$yearIndex],
                        json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
                        $data,
                    ];
                    if (count($accidentBatch) >= 1000) {
                        $indexedAccidents = $accidentBatch;
                        $firstAccidentId = insertAccidents($db, $accidentBatch);
                        foreach ($indexedAccidents as $offset => $indexedAccident) {
                            $accidentData = $indexedAccident[3];
                            $accidentId = $firstAccidentId + $offset;
                            foreach ($accidentData as $name => $value) {
                                $filterBatch[] = [
                                    $accidentId,
                                    $name,
                                    $value,
                                    numericFilterValue($value),
                                ];
                            }
                        }
                        if (count($filterBatch) >= 10000) {
                            insertFilterValues($db, $filterBatch);
                        }
                    }
                    $completedRows = $line - 1;
                    if ($completedRows % 1000 === 0) {
                        printFileProgress($fileName, $completedRows, $totalRows);
                    }
                }
                if ($accidentBatch) {
                    $indexedAccidents = $accidentBatch;
                    $firstAccidentId = insertAccidents($db, $accidentBatch);
                    foreach ($indexedAccidents as $offset => $indexedAccident) {
                        $accidentData = $indexedAccident[3];
                        $accidentId = $firstAccidentId + $offset;
                        foreach ($accidentData as $name => $value) {
                            $filterBatch[] = [
                                $accidentId,
                                $name,
                                $value,
                                numericFilterValue($value),
                            ];
                        }
                    }
                }
                insertFilterValues($db, $filterBatch);
                printFileProgress($fileName, $totalRows, $totalRows);
            } finally {
                fclose($handle);
            }
                fwrite(STDOUT, 'Imported ' . basename($file) . PHP_EOL);
                fflush(STDOUT);
        }
        $db->commit();
        } catch (Throwable $error) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            throw $error;
        } finally {
            $db->exec('SET foreign_key_checks = 1');
        }
    } finally {
        fwrite(STDOUT, 'Building filter lookup indexes...' . PHP_EOL);
        fflush(STDOUT);
        updateFilterIndexes($db, true);
    }
}

try {
    importCsvFiles(database());
} catch (Throwable $error) {
    fwrite(STDERR, 'Import failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}