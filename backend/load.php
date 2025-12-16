<?php
require_once __DIR__ . '/config.public.php';
require_once __DIR__ . '/extract.php';

header('Content-Type: application/json; charset=utf-8');


$cityKey = $_GET['city'] ?? null;

try {
    if ($cityKey === null || $cityKey === 'all') {
        $results = [];
        foreach (array_keys(CITIES) as $key) {
            $results[$key] = etl_and_get_data_for_city($key);
        }
        echo json_encode($results);
    } else {
        if (!isset(CITIES[$cityKey])) {
            http_response_code(400);
            echo json_encode(['error' => 'Unknown city']);
            exit;
        }
        $result = etl_and_get_data_for_city($cityKey);
        echo json_encode($result);
    }
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}

function etl_and_get_data_for_city(string $cityKey): array {
    $raw = fetch_city_raw($cityKey);
    if ($raw === null) {
        return ['error' => 'no data from API'];
    }

    $rows = transform_city_data($raw);
    if ($rows) {
        load_rows_for_city($cityKey, $rows);
    }

    $historyHourly = get_history_hourly_for_city($cityKey);

    $daily = $raw['daily'] ?? ['time' => [], 'weather_code' => [], 'temperature_2m_max' => [], 'precipitation_sum' => []];

    return [
        'hourly' => $historyHourly,
        'daily'  => $daily,
    ];
}

function get_history_hourly_for_city(string $cityKey): array {
    $city  = CITIES[$cityKey];
    $table = $city['table'];

    $db = db_connect();

    $sql = "
        SELECT ts, temperature, precipitation
        FROM `$table`
        WHERE is_daily = 0
        ORDER BY ts ASC
    ";
    $res = $db->query($sql);

    $hourly = [
        'time'           => [],
        'temperature_2m' => [],
        'precipitation'  => [],
    ];

    while ($row = $res->fetch_assoc()) {
        $iso = str_replace(' ', 'T', $row['ts']);
        $hourly['time'][]           = $iso;
        $hourly['temperature_2m'][] = $row['temperature'] !== null ? (float)$row['temperature'] : null;
        $hourly['precipitation'][]  = $row['precipitation'] !== null ? (float)$row['precipitation'] : null;
    }

    $db->close();

    return $hourly;
}

function merge_history_and_future(array $historyHourly, array $apiHourly): array {
    $now = new DateTimeImmutable();
    $todayStr = $now->format('Y-m-d');

    $hist = [
        'time'           => [],
        'temperature_2m' => [],
        'precipitation'  => [],
    ];

    foreach ($historyHourly['time'] as $i => $t) {
        $dateStr = substr($t, 0, 10);
        if ($dateStr <= $todayStr) {
            $hist['time'][]           = $t;
            $hist['temperature_2m'][] = $historyHourly['temperature_2m'][$i];
            $hist['precipitation'][]  = $historyHourly['precipitation'][$i];
        }
    }

    $future = [
        'time'           => [],
        'temperature_2m' => [],
        'precipitation'  => [],
    ];

    if (isset($apiHourly['time'])) {
        foreach ($apiHourly['time'] as $i => $t) {
            $dateStr = substr($t, 0, 10);
            if ($dateStr > $todayStr) {
                $future['time'][]           = $t;
                $future['temperature_2m'][] = $apiHourly['temperature_2m'][$i] ?? null;
                $future['precipitation'][]  = $apiHourly['precipitation'][$i]  ?? null;
            }
        }
    }

    return [
        'time'           => array_merge($hist['time'],           $future['time']),
        'temperature_2m' => array_merge($hist['temperature_2m'], $future['temperature_2m']),
        'precipitation'  => array_merge($hist['precipitation'],  $future['precipitation']),
    ];
}


function load_rows_for_city(string $cityKey, array $rows): int {
    $city  = CITIES[$cityKey];
    $table = $city['table'];
    $db    = db_connect();

    $sql = "
        INSERT INTO `$table` (ts, is_daily, temperature, precipitation, weather_code, weather_desc)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            temperature   = VALUES(temperature),
            precipitation = VALUES(precipitation),
            weather_code  = VALUES(weather_code),
            weather_desc  = VALUES(weather_desc)
    ";

    $stmt = $db->prepare($sql);
    if (!$stmt) {
        throw new RuntimeException('Prepare failed: ' . $db->error);
    }

    $inserted = 0;

    foreach ($rows as $r) {
        $ts            = $r['ts'];
        $is_daily      = (int)$r['is_daily'];
        $temperature   = $r['temperature'];
        $precipitation = $r['precipitation'];
        $weather_code  = $r['weather_code'];
        $weather_desc  = $r['weather_desc'];

        $stmt->bind_param(
            'siddis',
            $ts,
            $is_daily,
            $temperature,
            $precipitation,
            $weather_code,
            $weather_desc
        );

        if ($stmt->execute()) {
            $inserted++;
        } else {
            error_log("Insert failed for $cityKey @ $ts: " . $stmt->error);
        }
    }

    $stmt->close();
    $db->close();

    return $inserted;
}
