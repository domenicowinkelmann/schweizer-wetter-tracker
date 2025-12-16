<?php
require_once __DIR__ . '/config.public.php';

function fetch_city_raw(string $cityKey): ?array {
    if (!isset(CITIES[$cityKey])) {
        throw new InvalidArgumentException('Unknown city key: ' . $cityKey);
    }
    $city = CITIES[$cityKey];

    $baseUrl = 'https://api.open-meteo.com/v1/forecast';
    $query = http_build_query([
        'latitude'       => $city['lat'],
        'longitude'      => $city['lon'],
        'hourly'         => 'temperature_2m,precipitation',
        'daily'          => 'weather_code,temperature_2m_max,precipitation_sum',
        'timezone'       => 'auto',
        'forecast_days'  => 9,
    ]);

    $url = $baseUrl . '?' . $query;

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 15,
    ]);

    $response = curl_exec($ch);
    if ($response === false) {
        error_log('cURL error for ' . $cityKey . ': ' . curl_error($ch));
        curl_close($ch);
        return null;
    }
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($status !== 200) {
        error_log('Open-Meteo returned status ' . $status . ' for ' . $cityKey);
        return null;
    }

    $data = json_decode($response, true);
    return is_array($data) ? $data : null;
}

function transform_city_data(array $raw): array {
    $rows = [];

    $today = new DateTimeImmutable('today');
    $todayStr = $today->format('Y-m-d');

    if (isset($raw['hourly']['time'])) {
        $times  = $raw['hourly']['time'];
        $temps  = $raw['hourly']['temperature_2m'] ?? [];
        $precip = $raw['hourly']['precipitation'] ?? [];

        foreach ($times as $i => $iso) {
            $ts   = substr($iso, 0, 19);
            $date = substr($ts, 0, 10);

            if ($date !== $todayStr) {
                continue;
            }

            $rows[] = [
                'ts'            => str_replace('T', ' ', $ts),
                'is_daily'      => 0,
                'temperature'   => $temps[$i]  ?? null,
                'precipitation' => $precip[$i] ?? null,
                'weather_code'  => null,
                'weather_desc'  => null,
            ];
        }
    }

    if (isset($raw['daily']['time'])) {
        $times  = $raw['daily']['time'];
        $codes  = $raw['daily']['weather_code']       ?? [];
        $tmax   = $raw['daily']['temperature_2m_max'] ?? [];
        $psum   = $raw['daily']['precipitation_sum']  ?? [];

        foreach ($times as $i => $dateStr) {
            if ($dateStr !== $todayStr) {
                continue;
            }

            $code = $codes[$i] ?? null;
            $desc = $code !== null && isset(WMO_CODES[$code]) ? WMO_CODES[$code] : null;

            $rows[] = [
                'ts'            => $dateStr . ' 00:00:00',
                'is_daily'      => 1,
                'temperature'   => $tmax[$i] ?? null,
                'precipitation' => $psum[$i] ?? null,
                'weather_code'  => $code,
                'weather_desc'  => $desc,
            ];
        }
    }

    return $rows;
}
