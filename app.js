let toastTimeout;
function toast(message) {
  const element = document.getElementById('toast');
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => element.classList.remove('show'), 2300);
}

document.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      toast('Copied to clipboard.');
    } catch {
      const address = button.closest('.place')?.querySelector('.chinese');
      const selection = window.getSelection();
      if (address && selection) {
        const range = document.createRange();
        range.selectNodeContents(address);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      toast('Select and copy the Chinese text manually.');
    }
  });
});

const installButton = document.getElementById('installBtn');
const installHelp = document.getElementById('installHelp');
let installPrompt;

if (navigator.standalone || window.matchMedia('(display-mode: standalone)').matches) {
  installHelp.hidden = true;
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  installButton.hidden = true;
  try {
    await prompt.prompt();
  } catch {
    toast('Use your browser menu to install the guide.');
  }
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installButton.hidden = true;
  installHelp.hidden = true;
});

const workers = navigator.serviceWorker;
const registerGuide = () => workers?.register('./sw.js').catch(() => null);
const initialRegistration = registerGuide();
const offlineButton = document.getElementById('offlineBtn');
const offlineStatus = document.getElementById('offlineStatus');

function requestOfflineSave() {
  return new Promise(resolve => {
    let channel;
    let currentWorker;
    const finish = saved => {
      clearTimeout(timeout);
      channel?.port1.close();
      workers.removeEventListener('controllerchange', send);
      resolve(saved);
    };
    const send = () => {
      const worker = workers.controller;
      if (!worker || worker === currentWorker) return;
      currentWorker = worker;
      channel?.port1.close();
      channel = new MessageChannel();
      channel.port1.onmessage = event => finish(event.data === true);
      try {
        worker.postMessage('save-guide', [channel.port2]);
      } catch {
        finish(false);
      }
    };
    const timeout = setTimeout(() => finish(false), 12000);
    workers.addEventListener('controllerchange', send);
    send();
    if (!currentWorker) {
      initialRegistration.then(registration => registration || registerGuide()).then(registration => {
        if (!registration && !currentWorker) finish(false);
      });
    }
  });
}

offlineButton.addEventListener('click', async () => {
  if (!workers) {
    offlineStatus.textContent = 'To save this guide, open its HTTPS link in Safari or Chrome.';
    return;
  }
  offlineButton.disabled = true;
  offlineStatus.textContent = 'Saving the guide…';
  const saved = await requestOfflineSave();
  offlineButton.disabled = false;
  offlineStatus.textContent = saved
    ? 'Guide ready for offline use. External maps and websites require internet access.'
    : 'Could not save the guide. Reload it while online and try again.';
});

const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
const labels = ['Tue 1', 'Wed 2', 'Thu 3', 'Fri 4', 'Sat 5'];

function weatherIcon(code) {
  if (code === 0) return '☀️';
  if (code <= 3) return '⛅';
  if (code <= 48) return '🌫️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '❄️';
  if (code <= 82) return '🌦️';
  return '⛈️';
}

function renderWeather(data, fetchedAt, cached = false) {
  const grid = document.getElementById('weatherGrid');
  const daily = data.daily || {};
  grid.innerHTML = days.map((date, index) => {
    const label = labels[index];
    const day = daily.time?.indexOf(date) ?? -1;
    if (day === -1) {
      return `<div class="weather-day"><b>${label}</b><span class="icon">📅</span><span class="rain">Not yet available</span></div>`;
    }
    const high = Math.round(daily.temperature_2m_max[day]);
    const low = Math.round(daily.temperature_2m_min[day]);
    const chance = daily.precipitation_probability_max?.[day];
    const rain = Number.isFinite(chance) ? `${chance}%` : '–';
    return `<div class="weather-day"><b>${label}</b><span class="icon">${weatherIcon(daily.weather_code[day])}</span><span class="temp">${high}° / ${low}°</span><span class="rain">☔ ${rain}</span></div>`;
  }).join('');
  const timestamp = new Date(fetchedAt).toLocaleString('en-GB', { timeZone: 'Asia/Shanghai' });
  weatherNote.textContent = `${cached ? 'Saved forecast' : 'Live forecast'} · ${timestamp} (Changsha time). Forecasts appear when the dates are within the provider’s forecast window.`;
}

const refreshWeather = document.getElementById('refreshWeather');
const weatherNote = document.getElementById('weatherNote');
const weatherKey = 'apctt-changsha-weather';
const forecastUrl = 'https://api.open-meteo.com/v1/forecast?latitude=28.2282&longitude=112.9388&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FShanghai&forecast_days=16';

async function updateWeather(force = false) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(weatherKey));
  } catch {
    // The forecast still works when browser storage is unavailable.
  }
  if (saved && !force && Date.now() - saved.time < 3 * 60 * 60 * 1000) {
    renderWeather(saved.data, saved.time, true);
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  refreshWeather.disabled = true;
  try {
    const response = await fetch(forecastUrl, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('Forecast unavailable');
    const data = await response.json();
    const time = Date.now();
    renderWeather(data, time);
    try {
      localStorage.setItem(weatherKey, JSON.stringify({ time, data }));
    } catch {
      // Leave the live forecast visible even if it cannot be saved.
    }
  } catch {
    if (saved) {
      renderWeather(saved.data, saved.time, true);
      weatherNote.textContent += ' · Could not refresh the forecast.';
    } else {
      document.getElementById('weatherGrid').innerHTML = '<div class="loading">Forecast currently unavailable.</div>';
      weatherNote.textContent = 'Seasonal guidance: typical December temperatures are around 8–15°C, often rainy and humid.';
    }
  } finally {
    clearTimeout(timeout);
    refreshWeather.disabled = false;
  }
}

refreshWeather.addEventListener('click', () => updateWeather(true));
updateWeather();
