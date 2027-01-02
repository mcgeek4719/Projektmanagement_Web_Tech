<?php

declare(strict_types=1);

// Number of accidents per district. Accepts the same filters as accidents.php, for example
// api/districts.php?filter.UJAHR.min=2020&filter.ULAND=01&filter.ULAND=02

require_once dirname(__DIR__) . '/php_files/config.php';

header('Content-Type: application/json; charset=utf-8');

// Filter name => column in accident_stats
const FILTER_COLUMNS = [
    'UJAHR' => 'year',
    'ULAND' => 'ULAND', 'UMONAT' => 'UMONAT', 'UWOCHENTAG' => 'UWOCHENTAG', 'USTUNDE' => 'USTUNDE',
    'UKATEGORIE' => 'UKATEGORIE', 'UART' => 'UART', 'UTYP1' => 'UTYP1',
    'ULICHTVERH' => 'ULICHTVERH', 'USTRZUSTAND' => 'USTRZUSTAND',
    'ISTRAD' => 'ISTRAD', 'ISTPKW' => 'ISTPKW', 'ISTFUSS' => 'ISTFUSS',
    'ISTKRAD' => 'ISTKRAD', 'ISTGKFZ' => 'ISTGKFZ', 'ISTSONSTIGE' => 'ISTSONSTIGE',
];

function fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

// Returns [SQL condition, values] for one parameter such as filter.ULAND or filter.USTUNDE.min
function condition(string $key, array $items): array
{
    if (!preg_match('/^filter\.([A-Z0-9_]+?)(?:\.(min|max))?$/', $key, $match) || !isset(FILTER_COLUMNS[$match[1]])) {
        fail(400, 'Unknown query parameter: ' . $key);
    }
    $column = FILTER_COLUMNS[$match[1]];
    $bound = $match[2] ?? null;
    if (count($items) > 100 || ($bound !== null && count($items) !== 1)) {
        fail(400, 'Invalid filter values: ' . $key);
    }
    foreach ($items as $item) {
        if (!preg_match('/^\d{1,4}$/', $item)) {
            fail(400, 'Filter values must be whole numbers: ' . $key);
        }
    }
    $values = array_map('intval', $items);
    if ($bound !== null) {
        return [$column . ($bound === 'min' ? ' >= ?' : ' <= ?'), $values];
    }
    return [$column . ' IN (' . implode(',', array_fill(0, count($values), '?')) . ')', $values];
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET');
    fail(405, 'Method not allowed');
}

// $_GET would replace the dots in the names and drop repeated parameters
$query = [];
foreach (array_filter(explode('&', $_SERVER['QUERY_STRING'] ?? ''), 'strlen') as $part) {
    [$key, $value] = array_pad(explode('=', $part, 2), 2, '');
    $query[urldecode($key)][] = urldecode($value);
}

$conditions = ['1 = 1'];
$values = [];
$yearConditions = ['1 = 1'];
$yearValues = [];
$stateConditions = ['1 = 1'];
$stateValues = [];
foreach ($query as $key => $items) {
    $key = (string) $key;
    [$sql, $conditionValues] = condition($key, $items);
    $conditions[] = $sql;
    array_push($values, ...$conditionValues);
    if (str_starts_with($key, 'filter.UJAHR')) {
        $yearConditions[] = $sql;
        array_push($yearValues, ...$conditionValues);
    }
    if (str_starts_with($key, 'filter.ULAND')) {
        $stateConditions[] = $sql;
        array_push($stateValues, ...$conditionValues);
    }
    if (str_starts_with($key, 'filter.ISTGKFZ')) {
        // 2016 and 2017 have no separate value for trucks, so these years must not lower the average
        $conditions[] = 'year >= 2018';
        $yearConditions[] = 'year >= 2018';
    }
}

try {
    $db = database();

    // The states joined in different years. Only years with data may count for the average per year.
    $statement = $db->prepare('SELECT district, year FROM accident_stats WHERE '
        . implode(' AND ', $yearConditions) . ' GROUP BY district, year');
    $statement->execute($yearValues);
    $years = [];
    foreach ($statement as $row) {
        $years[$row['district']] = ($years[$row['district']] ?? 0) + 1;
    }

    $statement = $db->prepare('SELECT district, COUNT(*) AS total,'
        . ' SUM(UKATEGORIE = 1) AS killed, SUM(UKATEGORIE = 2) AS severe, SUM(UKATEGORIE = 3) AS light'
        . ' FROM accident_stats WHERE ' . implode(' AND ', $conditions) . ' GROUP BY district');
    $statement->execute($values);
    $counts = [];
    foreach ($statement as $row) {
        $counts[$row['district']] = $row;
    }

    $statement = $db->prepare('SELECT code, lat, lng FROM districts WHERE '
        . implode(' AND ', $stateConditions) . ' ORDER BY code');
    $statement->execute($stateValues);
    $results = [];
    foreach ($statement as $district) {
        $code = $district['code'];
        $results[] = [
            'code' => $code,
            'lat' => round((float) $district['lat'], 5),
            'lng' => round((float) $district['lng'], 5),
            'years' => $years[$code] ?? 0, // 0: no data for the selected period
            'total' => (int) ($counts[$code]['total'] ?? 0),
            'killed' => (int) ($counts[$code]['killed'] ?? 0),
            'severe' => (int) ($counts[$code]['severe'] ?? 0),
            'light' => (int) ($counts[$code]['light'] ?? 0),
        ];
    }
    echo json_encode(['results' => $results], JSON_THROW_ON_ERROR);
} catch (PDOException $error) {
    error_log($error->getMessage());
    fail(503, $error->getCode() === '42S02'
        ? 'Kreisdaten fehlen, bitte zuerst build_districts.php ausführen'
        : 'Database unavailable; check config.php');
}
