<?php
require_once __DIR__ . '/config.secure.php';

const CITIES = [
    'Zurich'   => ['table' => 'zurich',   'name' => 'Zürich',     'lat' => 47.37, 'lon' => 8.54],
    'Geneva'   => ['table' => 'geneva',   'name' => 'Genf',       'lat' => 46.20, 'lon' => 6.14],
    'Basel'    => ['table' => 'basel',    'name' => 'Basel',      'lat' => 47.56, 'lon' => 7.59],
    'Bern'     => ['table' => 'bern',     'name' => 'Bern',       'lat' => 46.95, 'lon' => 7.44],
    'Lucerne'  => ['table' => 'lucerne',  'name' => 'Luzern',     'lat' => 47.05, 'lon' => 8.31],
    'Chur'     => ['table' => 'chur',     'name' => 'Chur',       'lat' => 46.85, 'lon' => 9.53],
    'StGallen' => ['table' => 'stgallen', 'name' => 'St. Gallen', 'lat' => 47.42, 'lon' => 9.37],
];

const WMO_CODES = [
    0 => 'Klarer Himmel', 1 => 'Überwiegend klar', 2 => 'Teilweise bewölkt', 3 => 'Bewölkt',
    45 => 'Nebel', 48 => 'Nebel mit Reif', 51 => 'Leichter Nieselregen', 53 => 'Mäßiger Nieselregen',
    55 => 'Dichter Nieselregen', 56 => 'Leichter gefrierender Nieselregen', 57 => 'Dichter gefrierender Nieselregen',
    61 => 'Leichter Regen', 63 => 'Mäßiger Regen', 65 => 'Starker Regen', 66 => 'Leichter gefrierender Regen',
    67 => 'Starker gefrierender Regen', 71 => 'Leichter Schneefall', 73 => 'Mäßiger Schneefall',
    75 => 'Starker Schneefall', 77 => 'Schneegriesel', 80 => 'Leichte Regenschauer', 81 => 'Mäßige Regenschauer',
    82 => 'Heftige Regenschauer', 85 => 'Leichte Schneeschauer', 86 => 'Starke Schneeschauer',
    95 => 'Gewitter', 96 => 'Gewitter mit leichtem Hagel', 99 => 'Gewitter mit starkem Hagel',
];