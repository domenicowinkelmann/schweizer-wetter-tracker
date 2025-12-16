const CITIES = {
    Zurich:  { name: 'Zürich',  lat: 47.37, lon: 8.54 },
    Geneva:  { name: 'Genf',    lat: 46.20, lon: 6.14 },
    Basel:   { name: 'Basel',   lat: 47.56, lon: 7.59 },
    Bern:    { name: 'Bern',    lat: 46.95, lon: 7.44 },
    Lucerne: { name: 'Luzern',  lat: 47.05, lon: 8.31 },
    Chur:    { name: 'Chur',    lat: 46.85, lon: 9.53 },
    StGallen:{ name: 'St. Gallen', lat: 47.42, lon: 9.37 },
};

const WMO_CODES = {
    0: 'Klarer Himmel', 1: 'Überwiegend klar', 2: 'Teilweise bewölkt', 3: 'Bewölkt',
    45: 'Nebel', 48: 'Nebel mit Reif', 51: 'Leichter Nieselregen', 53: 'Mäßiger Nieselregen',
    55: 'Dichter Nieselregen', 56: 'Leichter gefrierender Nieselregen', 57: 'Dichter gefrierender Nieselregen',
    61: 'Leichter Regen', 63: 'Mäßiger Regen', 65: 'Starker Regen', 66: 'Leichter gefrierender Regen',
    67: 'Starker gefrierender Regen', 71: 'Leichter Schneefall', 73: 'Mäßiger Schneefall',
    75: 'Starker Schneefall', 77: 'Schneegriesel', 80: 'Leichte Regenschauer', 81: 'Mäßige Regenschauer',
    82: 'Heftige Regenschauer', 85: 'Leichte Schneeschauer', 86: 'Starke Schneeschauer',
    95: 'Gewitter', 96: 'Gewitter mit leichtem Hagel', 99: 'Gewitter mit starkem Hagel'
};

const COLORS = {
    red: '#D52B1E',
    blue: '#3b82f6',
    grid: '#e2e8f0'
};

let currentChart = null;
let selectedCityKey = 'Zurich';
let selectedDays = 7;
let lastHourlyData = null;

const els = {
  citySelect: document.getElementById('citySelect'),
  refreshBtn: document.getElementById('refreshBtn'),
  refreshIcon: document.getElementById('refreshIcon'),
  lastUpdated: document.getElementById('lastUpdated'),
  loaderContainer: document.getElementById('loaderContainer'),
  contentArea: document.getElementById('contentArea'),
  errorContainer: document.getElementById('errorContainer'),
  errorText: document.getElementById('errorText'),
  chartCanvas: document.getElementById('weatherChart'),
  forecastGrid: document.getElementById('forecastGrid'),
  timeRangeSelect: document.getElementById('timeRangeSelect'),
};

function populateCitySelect() {
    els.citySelect.innerHTML = '';

    Object.entries(CITIES).forEach(([key, cfg]) => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = cfg.name;
        els.citySelect.appendChild(opt);
    });

    els.citySelect.value = selectedCityKey;
}

async function init() {
    populateCitySelect();

    try {
        await fetch('/backend/load.php?city=all');
    } catch (e) {
        console.error('ETL all cities failed', e);
    }

    els.citySelect.addEventListener('change', (e) => {
        selectedCityKey = e.target.value;
        fetchData();
    });

    els.refreshBtn.addEventListener('click', () => {
        fetchData();
    });

    els.timeRangeSelect.addEventListener('change', (e) => {
    selectedDays = parseInt(e.target.value, 10);
    console.log('time range change: ', selectedDays);
        if (lastHourlyData) {
            let filtered = filterHourlyByDays(lastHourlyData, selectedDays);
            filtered = aggregateHourly(filtered, selectedDays);
            renderChart(filtered);
        }
    });

    fetchData();
}

async function fetchData() {
    showLoader();
    hideError();

    try {
        const url = `/backend/load.php?city=${selectedCityKey}`;
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`backend: ${response.status}`);
        }

        const data = await response.json();
        updateUI(data);

    } catch (error) {
        console.error('backend error, fallback:', error);
        const fallback = generateFallbackData();
        updateUI(fallback);
        showError('Verbindung fehlgeschlagen. Zeige generierte Demo-Daten.');
    } finally {
        hideLoader();
    }
}

function generateFallbackData() {
    const now = new Date();
    const hourly = { time: [], temperature_2m: [], precipitation: [] };
    const daily = { time: [], weather_code: [], temperature_2m_max: [], precipitation_sum: [] };

    for (let i = 0; i < 216; i++) {
        const time = new Date(now.getTime() + i * 3600000);
        hourly.time.push(time.toISOString());
        const temp = 15 + 5 * Math.sin(i / 12);
        hourly.temperature_2m.push(parseFloat((temp + Math.random()).toFixed(1)));
        hourly.precipitation.push(Math.random() > 0.8 ? parseFloat((Math.random() * 2).toFixed(1)) : 0);
    }

    for (let i = 0; i < 9; i++) {
        const date = new Date(now.getTime() + i * 86400000);
        daily.time.push(date.toISOString().split('T')[0]);
        daily.weather_code.push(Math.random() > 0.5 ? 61 : 0);
        daily.temperature_2m_max.push(parseFloat((18 + Math.random() * 5).toFixed(1)));
        daily.precipitation_sum.push(parseFloat((Math.random() * 5).toFixed(1)));
    }

    return { hourly, daily };
}

function filterHourlyByDays(hourly, days) {
    if (!hourly || !hourly.time || hourly.time.length === 0) {
        return { time: [], temperature_2m: [], precipitation: [] };
    }

    const now = new Date();
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const filtered = {
        time: [],
        temperature_2m: [],
        precipitation: [],
    };

    hourly.time.forEach((iso, i) => {
        const t = new Date(iso);
        if (t >= cutoff && t <= now) {
            filtered.time.push(iso);
            filtered.temperature_2m.push(hourly.temperature_2m[i]);
            filtered.precipitation.push(hourly.precipitation[i]);
        }
    });

    return filtered;
}

function aggregateHourly(hourly, days) {
    if (days <= 7) return hourly;

    const byDate = new Map();

    hourly.time.forEach((iso, i) => {
        const dateKey = iso.slice(0, 10);
        const temp    = hourly.temperature_2m[i];
        const precip  = hourly.precipitation[i];

        if (!byDate.has(dateKey)) {
            byDate.set(dateKey, {
                count: 0,
                tempSum: 0,
                precipSum: 0
            });
        }
        const acc = byDate.get(dateKey);
        acc.count += 1;
        acc.tempSum += temp;
        acc.precipSum += precip;
    });

    const dates = Array.from(byDate.keys()).sort();
    const agg = {
        time: [],
        temperature_2m: [],
        precipitation: [],
    };

    dates.forEach(dateKey => {
        const acc = byDate.get(dateKey);
        agg.time.push(dateKey + 'T12:00:00');
        agg.temperature_2m.push(acc.tempSum / acc.count);
        agg.precipitation.push(acc.precipSum);
    });

    return agg;
}

function updateUI(data) {
    updateTimestamp();
    console.log('updateUI hourly length: ', data.hourly.time.length);

    lastHourlyData = data.hourly;

    let filtered = filterHourlyByDays(lastHourlyData, selectedDays);
    filtered = aggregateHourly(filtered, selectedDays);

    renderChart(filtered);
    renderForecast(data.daily);
    els.contentArea.classList.remove('hidden');
}

function updateTimestamp() {
    const now = new Date();
    const dateStr = now.toLocaleDateString('de-CH', { day: '2-digit', month: 'short' });
    const timeStr = now.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
    els.lastUpdated.textContent = `Aktualisiert: ${dateStr} ${timeStr}`;
}

function showLoader() {
    els.loaderContainer.classList.remove('hidden');
    els.contentArea.classList.add('hidden');
    els.refreshIcon.classList.add('animate-spin');
    els.refreshBtn.disabled = true;
    els.refreshBtn.classList.add('opacity-75');
}

function hideLoader() {
    els.loaderContainer.classList.add('hidden');
    els.refreshIcon.classList.remove('animate-spin');
    els.refreshBtn.disabled = false;
    els.refreshBtn.classList.remove('opacity-75');
}

function showError(msg) {
    els.errorText.textContent = msg;
    els.errorContainer.classList.remove('hidden');
}

function hideError() {
    els.errorContainer.classList.add('hidden');
}

function renderChart(hourly) {
   if (currentChart) {
        currentChart.destroy();
        currentChart = null;
    }

    const count = hourly.time.length;

    if (count < 2) {
        const ctx = els.chartCanvas.getContext('2d');
        if (ctx) {
        ctx.clearRect(0, 0, els.chartCanvas.width, els.chartCanvas.height);
        }

        showError('Für diesen Zeitraum sind zu wenig Daten vorhanden, um einen Verlauf anzuzeigen.');
        return;
    }

    hideError();

    const chartData = hourly.time.map((t, i) => ({
        x: t,
        temp: hourly.temperature_2m[i],
        precip: hourly.precipitation[i]
    }));


    const ctx = els.chartCanvas.getContext('2d');
    const showMonthsOnly = selectedDays >= 90;
    const now = new Date();
    const minX = new Date(now.getTime() - selectedDays * 24 * 60 * 60 * 1000);
    const maxX = now;

    currentChart = new Chart(ctx, {
        type: 'bar',
        data: {
            datasets: [
                {
                    type: 'line',
                    label: 'Temperatur (°C)',
                    data: chartData.map(d => ({ x: d.x, y: d.temp })),
                    borderColor: COLORS.red,
                    backgroundColor: COLORS.red,
                    yAxisID: 'y',
                    tension: 0.4,
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    borderWidth: 2
                },
                {
                    type: 'bar',
                    label: 'Niederschlag (mm)',
                    data: chartData.map(d => ({ x: d.x, y: d.precip })),
                    backgroundColor: COLORS.blue,
                    borderColor: '#bfdbfe',
                    borderWidth: {
                        top: 0,
                        bottom: 0,
                        left: 1,
                        right: 1
                    },
                    yAxisID: 'y1',
                    barThickness: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    position: 'top',
                    align: 'end'
                },
                tooltip: {
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    titleColor: '#1e293b',
                    bodyColor: '#1e293b',
                    borderColor: '#e2e8f0',
                    borderWidth: 1,
                    callbacks: {
                        title: (items) => {
                            if(!items.length) return '';
                            const date = new Date(items[0].parsed.x);
                            return date.toLocaleDateString('de-CH', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute:'2-digit' });
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    min: minX.getTime(),
                    max: maxX.getTime(),
                    time: {
                        unit: showMonthsOnly ? 'month' : 'day',
                        displayFormats: showMonthsOnly ? { month: 'MMM' } : { day: 'dd.MM' },
                        tooltipFormat: showMonthsOnly ? 'dd.MM.yyyy HH:mm' : 'dd.MM HH:mm'
                    },
                    ticks: {
                        color: '#64748b',
                        callback: function (value) {
                        const d = new Date(value);
                        if (selectedDays >= 90) {
                            return d.toLocaleDateString('de-CH', { month: 'short' });
                        }
                        return d.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit' });
                        }
                    },
                    grid: { display: false }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Temperatur (°C)',
                        color: COLORS.red
                    },
                    ticks: {
                        color: COLORS.red
                    },
                    grid: {
                        color: '#f1f5f9'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Niederschlag (mm)',
                        color: COLORS.blue
                    },
                    ticks: {
                        color: COLORS.blue
                    },
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}

function renderForecast(daily) {
    els.forecastGrid.innerHTML = '';
    
    daily.time.forEach((dateStr, i) => {
        const weatherCode = daily.weather_code[i];
        const maxTemp = daily.temperature_2m_max[i];
        const precipSum = daily.precipitation_sum[i];
        const weatherDesc = WMO_CODES[weatherCode] || 'Unbekannt';
        const date = new Date(dateStr);
        
        const card = document.createElement('div');
        card.className = 'bg-white rounded-xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-shadow';
        card.innerHTML = `
            <div class="flex items-center justify-between mb-3">
                <span class="text-slate-900 font-bold text-lg capitalize">
                    ${date.toLocaleDateString('de-CH', { weekday: 'long' })}
                </span>
                <span class="text-slate-400 text-sm font-medium">
                    ${date.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit' })}
                </span>
            </div>
            
            <div class="mb-4">
                <div class="text-sm font-medium text-slate-700 bg-slate-50 px-3 py-1.5 rounded-full inline-block border border-slate-100">
                    ${weatherDesc}
                </div>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div class="flex flex-col">
                    <div class="flex items-center text-slate-500 text-xs mb-1">
                        <!-- Thermometer -->
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mr-1 text-swiss-red"><path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/></svg>
                        <span>Max Temp</span>
                    </div>
                    <span class="text-xl font-semibold text-slate-800">
                        ${maxTemp}°
                    </span>
                </div>
                <div class="flex flex-col">
                     <div class="flex items-center text-slate-500 text-xs mb-1">
                        <!-- CloudRain -->
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mr-1 text-blue-500"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/></svg>
                        <span>Niederschlag</span>
                    </div>
                    <span class="text-xl font-semibold text-slate-800">
                        ${precipSum} <span class="text-sm font-normal text-slate-500">mm</span>
                    </span>
                </div>
            </div>
        `;
        els.forecastGrid.appendChild(card);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    init();
});
