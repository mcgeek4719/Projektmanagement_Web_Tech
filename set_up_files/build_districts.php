<?php

declare(strict_types=1);

// Builds the table accident_stats for the district view (map zoomed out) from the imported accidents.
// Run it after import.php. It only reads the existing tables and can be repeated at any time.

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Run this script from the command line.\n");
}

require_once dirname(__DIR__) . '/php_files/config.php';

// Same column names as in the CSV data, all of them contain small whole numbers
const STAT_COLUMNS = [
    'ULAND', 'UMONAT', 'UWOCHENTAG', 'USTUNDE', 'UKATEGORIE', 'UART', 'UTYP1', 'ULICHTVERH', 'USTRZUSTAND',
    'ISTRAD', 'ISTPKW', 'ISTFUSS', 'ISTKRAD', 'ISTGKFZ', 'ISTSONSTIGE',
];

// Districts that were merged, so that all years are counted for the same district
const MERGED_DISTRICTS = [
    '03152' => '03159', // Göttingen (old)     -> Göttingen
    '03156' => '03159', // Osterode am Harz    -> Göttingen
    '16056' => '16063', // Eisenach            -> Wartburgkreis
];

const READ_SIZE = 5000;
const INSERT_SIZE = 500;

function wholeNumber(mixed $value): ?int
{
    $value = trim((string) $value);
    return preg_match('/^\d{1,3}$/', $value) ? (int) $value : null;
}

// ULAND (2 digits) + UREGBEZ (1) + UKREIS (2), the same key as in regionNames.js
function districtCode(array $data): ?string
{
    $state = trim((string) ($data['ULAND'] ?? ''));
    $region = trim((string) ($data['UREGBEZ'] ?? ''));
    $district = trim((string) ($data['UKREIS'] ?? ''));
    $code = str_pad($state, 2, '0', STR_PAD_LEFT)
        . str_pad($region, 1, '0', STR_PAD_LEFT)
        . str_pad($district, 2, '0', STR_PAD_LEFT);
    if ($state === '' || !preg_match('/^\d{5}$/', $code)) {
        return null;
    }
    if (str_starts_with($code, '11')) {
        return '11000'; // Berlin is a single district, some years contain its boroughs
    }
    return MERGED_DISTRICTS[$code] ?? $code;
}

// Returns null for missing coordinates and for coordinates outside of Germany
function coordinates(array $data): ?array
{
    $lat = (float) str_replace(',', '.', (string) ($data['YGCSWGS84'] ?? ''));
    $lng = (float) str_replace(',', '.', (string) ($data['XGCSWGS84'] ?? ''));
    return $lat > 47 && $lat < 56 && $lng > 5 && $lng < 16 ? [$lat, $lng] : null;
}

function createTables(PDO $db): void
{
    $columns = implode(', ', array_map(fn($name) => "$name TINYINT UNSIGNED NULL", STAT_COLUMNS));
    $db->exec('DROP TABLE IF EXISTS accident_stats');
    $db->exec("CREATE TABLE accident_stats (
        district CHAR(5) CHARACTER SET ascii NOT NULL,
        year SMALLINT UNSIGNED NOT NULL,
        accident_id BIGINT UNSIGNED NOT NULL,
        $columns,
        PRIMARY KEY (district, year, accident_id)
    ) ENGINE=InnoDB");

    $db->exec('DROP TABLE IF EXISTS districts');
    $db->exec('CREATE TABLE districts (
        code CHAR(5) CHARACTER SET ascii NOT NULL,
        ULAND TINYINT UNSIGNED NOT NULL,
        lat DOUBLE NOT NULL,
        lng DOUBLE NOT NULL,
        PRIMARY KEY (code)
    ) ENGINE=InnoDB');
}

function buildDistricts(PDO $db): void
{
    $total = (int) $db->query('SELECT COUNT(*) FROM accidents')->fetchColumn();
    if ($total === 0) {
        throw new RuntimeException('The table accidents is empty, run import.php first.');
    }
    createTables($db);

    $select = $db->prepare('SELECT id, year, data FROM accidents WHERE id > ? ORDER BY id LIMIT ' . READ_SIZE);
    $insertStart = 'INSERT INTO accident_stats (district, year, accident_id, ' . implode(', ', STAT_COLUMNS) . ') VALUES ';
    $placeholders = '(' . implode(',', array_fill(0, 3 + count(STAT_COLUMNS), '?')) . ')';

    $positions = []; // code => [sum of latitudes, sum of longitudes, count]
    $after = 0;
    $done = 0;
    $skipped = 0;

    while (true) {
        $select->execute([$after]);
        $accidents = $select->fetchAll();
        if (!$accidents) {
            break;
        }
        $rows = [];
        foreach ($accidents as $accident) {
            $after = (int) $accident['id'];
            $data = json_decode($accident['data'], true, 512, JSON_THROW_ON_ERROR);
            $code = districtCode($data);
            if ($code === null) {
                $skipped++;
                continue;
            }
            $row = [$code, (int) $accident['year'], $after];
            foreach (STAT_COLUMNS as $name) {
                $row[] = wholeNumber($data[$name] ?? '');
            }
            $rows[] = $row;

            $position = coordinates($data);
            if ($position !== null) {
                $positions[$code] ??= [0.0, 0.0, 0];
                $positions[$code][0] += $position[0];
                $positions[$code][1] += $position[1];
                $positions[$code][2]++;
            }
        }

        $db->beginTransaction();
        foreach (array_chunk($rows, INSERT_SIZE) as $chunk) {
            $db->prepare($insertStart . implode(',', array_fill(0, count($chunk), $placeholders)))
                ->execute(array_merge(...$chunk));
        }
        $db->commit();

        $done += count($accidents);
        fwrite(STDOUT, "\r" . number_format($done) . ' / ' . number_format($total) . ' accidents');
    }

    // The circle is placed at the average position of all accidents of the district
    $insertDistrict = $db->prepare('INSERT INTO districts (code, ULAND, lat, lng) VALUES (?, ?, ?, ?)');
    foreach ($positions as $code => [$lat, $lng, $count]) {
        $code = (string) $code;
        $insertDistrict->execute([$code, (int) substr($code, 0, 2), $lat / $count, $lng / $count]);
    }
    $db->exec('ANALYZE TABLE accident_stats');

    fwrite(STDOUT, PHP_EOL . count($positions) . ' districts created.' . PHP_EOL);
    if ($skipped > 0) {
        fwrite(STDOUT, number_format($skipped) . ' accidents without a valid district were skipped.' . PHP_EOL);
    }
}

try {
    buildDistricts(database());
} catch (Throwable $error) {
    fwrite(STDERR, PHP_EOL . 'Failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}
