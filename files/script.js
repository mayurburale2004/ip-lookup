let map;
let ipMarker;
let preciseMarker;

// Custom coloured pin icons so IP-based vs precise markers are visually distinct
function makeIcon(color) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:16px;height:16px;border-radius:50% 50% 50% 0;
      background:${color};transform:rotate(-45deg);
      border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);
    "></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 16]
  });
}

function initMap(lat, lon) {
  map = L.map('map', { zoomControl: true, attributionControl: true }).setView([lat, lon], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  ipMarker = L.marker([lat, lon], { icon: makeIcon('#1D4ED8') })
    .addTo(map)
    .bindPopup('Approximate location (from IP address)');
}

function revealText(el, text) {
  el.innerHTML = '';
  [...text].forEach((ch, i) => {
    const span = document.createElement('span');
    span.className = 'char';
    span.textContent = ch;
    span.style.animationDelay = (i * 18) + 'ms';
    el.appendChild(span);
  });
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('request failed: ' + res.status);
  return res.json();
}

async function loadIPv4AndLocation() {
  try {
    // ipwho.is — free, no API key, no signup. Returns IP + full geo + ISP info.
    const data = await fetchJSON('https://ipwho.is/');
    if (!data.success) throw new Error(data.message || 'lookup unsuccessful');

    revealText(document.getElementById('ipv4-readout'), data.ip || 'unavailable');
    document.getElementById('table-ipv4').textContent = data.ip || 'unavailable';

    document.getElementById('location-line').textContent =
      data.city ? '→ ' + data.city + ', ' + data.country : '→ ' + (data.country || 'location unavailable');

    document.getElementById('country-value').textContent = data.country || 'Unknown';
    document.getElementById('cc-value').textContent = data.country_code || 'XX';
    document.getElementById('city-value').textContent = data.city || 'Unknown';
    document.getElementById('region-value').textContent = data.region || 'Unknown';

    const conn = data.connection || {};
    document.getElementById('isp-value').textContent = conn.isp || conn.org || 'Unknown';

    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      initMap(data.latitude, data.longitude);
    } else {
      document.getElementById('map').outerHTML =
        '<div class="value muted" style="padding:20px;">Map unavailable — no coordinates returned.</div>';
    }
  } catch (err) {
    try {
      const fallback = await fetchJSON('https://api64.ipify.org?format=json');
      revealText(document.getElementById('ipv4-readout'), fallback.ip || 'unavailable');
      document.getElementById('table-ipv4').textContent = fallback.ip || 'unavailable';
    } catch (e) {
      document.getElementById('ipv4-readout').textContent = 'unable to resolve';
      document.getElementById('table-ipv4').innerHTML = '<span class="err">lookup failed</span>';
    }
    document.getElementById('location-line').textContent = '→ location lookup failed';
    ['country-value', 'cc-value', 'city-value', 'region-value', 'isp-value'].forEach(id => {
      document.getElementById(id).innerHTML = '<span class="err">lookup failed</span>';
    });
    document.getElementById('map').outerHTML =
      '<div class="value muted" style="padding:20px;">Map unavailable — location lookup failed.</div>';
  }
}

async function loadIPv6() {
  const el = document.getElementById('ipv6-value');
  try {
    const data = await fetchJSON('https://api6.ipify.org?format=json');
    el.textContent = data.ip || 'unavailable';
  } catch (err) {
    el.innerHTML = '<span class="muted">not available on this network</span>';
  }
}

function loadUserAgent() {
  document.getElementById('ua-value').textContent = navigator.userAgent;
}

async function copyText(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    // Fallback for browsers/contexts without Clipboard API access
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch (e) {
      return false;
    }
  }
}

function flashCopied(btn, defaultLabel) {
  btn.classList.add('copied');
  const labelSpan = btn.querySelector('span:last-child');
  if (labelSpan) labelSpan.textContent = 'Copied!'; else btn.textContent = 'Copied!';
  setTimeout(() => {
    btn.classList.remove('copied');
    if (labelSpan) labelSpan.textContent = defaultLabel; else btn.textContent = defaultLabel;
  }, 1600);
}

function setupCopyButtons() {
  // Main hero copy button — copies the IPv4 address
  const mainBtn = document.getElementById('copy-btn');
  mainBtn.addEventListener('click', async () => {
    const ip = document.getElementById('table-ipv4').textContent.trim();
    const ok = await copyText(ip);
    if (ok) flashCopied(mainBtn, 'Copy');
  });

  // Small copy buttons on table rows (IPv4 / IPv6)
  document.querySelectorAll('.copy-cell-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const targetId = btn.getAttribute('data-copy-target');
      const value = document.getElementById(targetId).textContent.trim();
      const ok = await copyText(value);
      if (ok) flashCopied(btn, 'Copy');
    });
  });
}

function setupGeolocation() {
  const btn = document.getElementById('locate-btn');
  const result = document.getElementById('geo-result');
  const legend = document.getElementById('legend-precise');

  btn.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      result.textContent = 'Geolocation is not supported by this browser.';
      result.classList.add('show', 'err-text');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Locating…';

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;

        result.classList.remove('err-text');
        result.textContent =
          'Precise: lat ' + latitude.toFixed(5) + ', lon ' + longitude.toFixed(5) +
          ' (±' + Math.round(accuracy) + 'm)';
        result.classList.add('show');

        if (map) {
          if (preciseMarker) map.removeLayer(preciseMarker);
          preciseMarker = L.marker([latitude, longitude], { icon: makeIcon('#0E8F87') })
            .addTo(map)
            .bindPopup('Precise location (device GPS / Wi-Fi)')
            .openPopup();

          legend.style.display = 'flex';

          const group = ipMarker
            ? L.featureGroup([ipMarker, preciseMarker])
            : L.featureGroup([preciseMarker]);
          map.fitBounds(group.getBounds().pad(0.3));
        }

        btn.disabled = false;
        btn.textContent = 'Show Precise Location';
      },
      (err) => {
        result.textContent = 'Could not get location: ' + err.message;
        result.classList.add('show', 'err-text');
        btn.disabled = false;
        btn.textContent = 'Show Precise Location';
      }
    );
  });
}

loadIPv4AndLocation();
loadIPv6();
loadUserAgent();
setupGeolocation();
setupCopyButtons();
