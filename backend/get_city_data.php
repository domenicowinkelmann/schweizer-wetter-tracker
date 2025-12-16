<?php
require_once __DIR__ . '/config.public.php';

header('Content-Type: application/json; charset=utf-8');

$cityKey = $_GET['city'] ?? 'Zurich';
if (!isset(CITIES[$cityKey])) {
    http_response_code(400);
    echo json_encode(['error' => 'Unknown city']);
    exit;
}
$city  = CITIES[$cityKey];
$table = $city['table'];

$db = db_connect();

$hourlySql = "SELECT ts, temperature, precipitation
              FROM `$table`
              WHERE is_daily = 0
              ORDER BY ts ASC";
$hourlyRes = $db->query($hourlySql);

$hourly = [
    'time'           => [],
    'temperature_2m' => [],
    'precipitation'  => [],
];

while ($row = $hourlyRes->fetch_assoc()) {
    $iso = str_replace(' ', 'T', $row['ts']);
    $hourly['time'][]           = $iso;
    $hourly['temperature_2m'][] = $row['temperature'] !== null ? (float)$row['temperature'] : null;
    $hourly['precipitation'][]  = $row['precipitation'] !== null ? (float)$row['precipitation'] : null;
}

$dailySql = "SELECT ts, temperature, precipitation, weather_code
             FROM `$table`
             WHERE is_daily = 1
             ORDER BY ts ASC";
$dailyRes = $db->query($dailySql);

$daily = [
    'time'              => [],
    'weather_code'      => [],
    'temperature_2m_max'=> [],
    'precipitation_sum' => [],
];

while ($row = $dailyRes->fetch_assoc()) {
    $date = substr($row['ts'], 0, 10);
    $daily['time'][]               = $date;
    $daily['weather_code'][]       = $row['weather_code'] !== null ? (int)$row['weather_code'] : null;
    $daily['temperature_2m_max'][] = $row['temperature'] !== null ? (float)$row['temperature'] : null;
    $daily['precipitation_sum'][]  = $row['precipitation'] !== null ? (float)$row['precipitation'] : null;
}

$db->close();

echo json_encode([
    'hourly' => $hourly,
    'daily'  => $daily,
]);
