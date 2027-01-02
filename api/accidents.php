<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/php_files/config.php';

header('Content-Type: application/json; charset=utf-8');

function fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function queryParameters(): array
{
    $parameters = [];
    foreach (explode('&', $_SERVER['QUERY_STRING'] ?? '') as $part) {
        if ($part === '') {
            continue;
        }
        [$key, $value] = array_pad(explode('=', $part, 2), 2, '');
        $key = urldecode($key);
        $parameters[$key][] = urldecode($value);
    }
    return $parameters;
}

function numericValue(string $value): float
{
    $normalized = str_replace(',', '.', $value);
    if (!preg_match('/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/', $normalized) || !is_finite((float) $normalized)) {
        fail(400, 'Invalid numeric range value');
    }
    return (float) $normalized;
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        header('Allow: GET');
        fail(405, 'Method not allowed');
    }

    $query = queryParameters();
    foreach (['limit', 'after'] as $key) {
        if (isset($query[$key]) && count($query[$key]) !== 1) {
            fail(400, 'Repeated pagination parameter');
        }
    }
    $limitValue = $query['limit'][0] ?? '100';
    $afterValue = $query['after'][0] ?? '0';
    if (!preg_match('/^\d+$/', $limitValue) || !preg_match('/^\d+$/', $afterValue)) {
        fail(400, 'limit and after must be integers');
    }
    $limit = (int) $limitValue;
    $after = (int) $afterValue;
    if ($limit < 1 || $limit > 1000 || $after < 0 || strlen($afterValue) > 19 || (strlen($afterValue) === 19 && strcmp($afterValue, '9223372036854775807') > 0)) {
        fail(400, 'limit must be 1..1000 and after non-negative');
    }

    $db = database();
    $columns = $db->query('SELECT name FROM accident_columns ORDER BY name')->fetchAll(PDO::FETCH_COLUMN);
    $knownColumns = array_fill_keys($columns, true);
    $sql = 'SELECT id, source, data FROM accidents WHERE id > ?';
    $values = [$after];
    $filters = [];

    foreach ($query as $key => $items) {
        if (in_array($key, ['limit', 'after'], true)) {
            continue;
        }
        if (preg_match('/^(.*)\.(min|max)$/', $key, $match)) {
            $name = $match[1];
            $kind = $match[2];
        } else {
            $name = $key;
            $kind = 'values';
        }
        if ($name !== 'year' && (!str_starts_with($name, 'filter.') || !isset($knownColumns[substr($name, 7)]))) {
            fail(400, 'Unknown query parameter: ' . $key);
        }
        if (!$items || count($items) > 500 || ($kind !== 'values' && count($items) !== 1)) {
            fail(400, 'Invalid filter values: ' . $key);
        }
        $filters[$name][$kind] = $items;
    }

    foreach ($filters as $name => $spec) {
        if (isset($spec['values']) && count($spec) !== 1) {
            fail(400, 'Cannot combine a set and range for ' . $name);
        }
        $isYear = $name === 'year';
        $filterName = $isYear ? null : substr($name, 7);

        if (isset($spec['values'])) {
            $items = $spec['values'];
            if ($isYear) {
                foreach ($items as $item) {
                    if (!preg_match('/^\d+$/', $item) || (int) $item < 1 || (int) $item > 9999) {
                        fail(400, 'year must be an integer from 1 to 9999');
                    }
                }
                $items = array_map('intval', $items);
            }
            if ($isYear) {
                $sql .= ' AND year IN (' . implode(',', array_fill(0, count($items), '?')) . ')';
            } else {
                $sql .= ' AND EXISTS (SELECT 1 FROM accident_filter_values fv'
                    . ' WHERE fv.accident_id = accidents.id'
                    . ' AND fv.name = ?'
                    . ' AND fv.value_text IN (' . implode(',', array_fill(0, count($items), '?')) . '))';
                $values[] = $filterName;
            }
            array_push($values, ...$items);
            continue;
        }

        $minimum = $spec['min'][0] ?? null;
        $maximum = $spec['max'][0] ?? null;
        $minNumber = $minimum === null ? null : numericValue($minimum);
        $maxNumber = $maximum === null ? null : numericValue($maximum);
        if ($minNumber !== null && $maxNumber !== null && $minNumber > $maxNumber) {
            fail(400, 'Range minimum exceeds maximum');
        }

        if ($isYear) {
            foreach ([[$minimum, $minNumber, '>='], [$maximum, $maxNumber, '<=']] as [$bound, $number, $operator]) {
                if ($bound !== null) {
                    if ($number != floor($number) || $number < 1 || $number > 9999) {
                        fail(400, 'year must be an integer from 1 to 9999');
                    }
                    $sql .= ' AND year ' . $operator . ' ?';
                    $values[] = (int) $number;
                }
            }
            continue;
        }

        $rangeClauses = [];
        $rangeValues = [];
        if ($minimum !== null) {
            $rangeClauses[] = 'fv.numeric_value >= ?';
            $rangeValues[] = str_replace(',', '.', $minimum);
        }
        if ($maximum !== null) {
            $rangeClauses[] = 'fv.numeric_value <= ?';
            $rangeValues[] = str_replace(',', '.', $maximum);
        }
        $sql .= ' AND EXISTS (SELECT 1 FROM accident_filter_values fv'
            . ' WHERE fv.accident_id = accidents.id'
            . ' AND fv.name = ?'
            . ' AND fv.numeric_value IS NOT NULL';
        if ($rangeClauses) {
            $sql .= ' AND ' . implode(' AND ', $rangeClauses);
        }
        $sql .= ')';
        $values[] = $filterName;
        array_push($values, ...$rangeValues);
    }

    $sql .= ' ORDER BY id LIMIT ?';
    $values[] = $limit + 1;
    $statement = $db->prepare($sql);
    foreach ($values as $index => $value) {
        $statement->bindValue($index + 1, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
    }
    $statement->execute();
    $rows = $statement->fetchAll();
    $hasMore = count($rows) > $limit;
    $rows = array_slice($rows, 0, $limit);
    $results = [];
    foreach ($rows as $row) {
        $data = json_decode($row['data'], true, 512, JSON_THROW_ON_ERROR);
        $results[] = [
            'id' => (int) $row['id'],
            'source' => $row['source'],
            'data' => array_merge(array_fill_keys($columns, null), $data),
        ];
    }
    echo json_encode([
        'results' => $results,
        'next_after' => $hasMore ? $results[count($results) - 1]['id'] : null,
    ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (PDOException $error) {
    error_log($error->getMessage());
    fail(503, 'Database unavailable; import the data and check config.php');
} catch (JsonException $error) {
    error_log($error->getMessage());
    fail(503, 'Could not encode accident data');
}