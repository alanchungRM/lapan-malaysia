(function(root) {
const $ = id => document.getElementById(id);
const panel = $('routeFuel');
const settings = $('fuelSettings');
const type = $('fuelType');
const economy = $('fuelEconomy');
const custom = $('fuelCustomPrice');
const round = $('fuelRoundTrip');
const roundLabel = $('fuelRoundTripLabel');
const priceSource = 'https://data.gov.my/data-catalogue/fuelprice';
const profileEconomy = {car: 12, motorcycle: 35, rv: 8};
const dieselTypes = ['diesel', 'diesel_eastmsia'];
const storageKey = 'lapan-fuel-profiles';
let profiles = {};
try {
 const saved = JSON.parse(localStorage.getItem(storageKey));
 if (saved && typeof saved === 'object') profiles = saved;
} catch {}

let active, returnContext, returnController, returnDistance, returnFailed;
let snapshot, fetchedAt = 0, pricesPending;
const t = (en, ms) => root.LapanI18n?.lang() === 'ms' ? ms : en;
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const currentProfile = () => $('vehicle').value === 'car' && $('rvEnabled').checked ? 'rv' : $('vehicle').value;
const format = (value, digits) => new Intl.NumberFormat('en-MY', {
 minimumFractionDigits: digits, maximumFractionDigits: digits
}).format(value);

function showSettings() {
 const key = currentProfile();
 settings.hidden = !Object.hasOwn(profileEconomy, key);
 for (const option of type.options) option.hidden = option.disabled = key === 'motorcycle' && dieselTypes.includes(option.value);
 const profile = profiles[key] || {};
 type.value = Array.from(type.options).some(option => !option.disabled && option.value === profile.fuel) ? profile.fuel : 'ron95_budi95';
 economy.value = inRange(profile.economy, 0.1, 200) ? profile.economy : profileEconomy[key] ?? '';
 custom.value = inRange(profile.custom, 0.01, 100) ? profile.custom : '';
}

function loadPrices() {
 if (Date.now() - fetchedAt < (snapshot?.stale ? 60000 : 900000)) return Promise.resolve();
 pricesPending ??= fetch('/api/fuel-prices', {signal: AbortSignal.timeout(12000)})
  .then(async response => {
   if (!response.ok) throw Error('Fuel prices unavailable');
   snapshot = await response.json();
   fetchedAt = Date.now();
  })
  .catch(() => {if (snapshot) snapshot = {...snapshot, stale: true}})
  .finally(() => {pricesPending = null; draw()});
 return pricesPending;
}

function draw() {
 if (!active) return;
 const output = $('fuelEstimate');
 const basis = $('fuelEstimateBasis');
 const kmPerLitre = economy.valueAsNumber;
 const override = custom.valueAsNumber;
 const official = snapshot?.prices?.[type.value];
 const manual = inRange(override, 0.01, 100);
 const rate = manual ? override : official;
 const fuelLabel = type.selectedOptions[0]?.textContent || '';
 output.textContent = t('Fuel estimate', 'Anggaran bahan api');
 basis.replaceChildren();
 if (!inRange(kmPerLitre, 0.1, 200) || !custom.validity.valid) {
  basis.textContent = t('Check your values in Fuel settings.', 'Semak nilai dalam Tetapan bahan api.');
  return;
 }
 const roundTrip = round.checked && returnContext;
 if (roundTrip && !Number.isFinite(returnDistance)) {
  const message = returnFailed
   ? t('Return route unavailable. Untick to see the one-way estimate.', 'Laluan pulang tidak tersedia. Nyahpilih untuk melihat anggaran sehala.')
   : t('Finding the return route…', 'Mencari laluan pulang…');
  basis.textContent = message;
  return;
 }
 const km = (active.distance + (roundTrip ? returnDistance : 0)) / 1000;
 const litres = km / kmPerLitre;
 const quantity = format(km, 1) + ' km · ' + format(litres, 1) + ' L · ' + fuelLabel + ' · ' + format(kmPerLitre, 1) + ' km/L';
 if (!Number.isFinite(rate) || rate <= 0) {
  basis.textContent = quantity + ' · ' + (pricesPending
   ? t('Checking official price…', 'Menyemak harga rasmi…')
   : t('Price unavailable. Enter a custom price in Fuel settings.', 'Harga tidak tersedia. Masukkan harga tersuai dalam Tetapan bahan api.'));
  return;
 }
 output.textContent += ' · RM ' + format(litres * rate, 2);
 basis.append(quantity + ' · RM ' + format(rate, 2) + '/L · ');
 if (manual) {
  basis.append(t('Custom price', 'Harga tersuai'));
 } else {
  const source = document.createElement('a');
  source.href = priceSource;
  source.target = '_blank';
  source.rel = 'noopener';
  source.textContent = t('MOF via data.gov.my', 'MOF melalui data.gov.my');
  basis.append(source, ' · ' + t('Effective ', 'Berkuat kuasa ') + snapshot.effectiveDate);
  if (snapshot.stale) basis.append(' · ' + t('Last available price', 'Harga terakhir yang tersedia'));
 }
}

round.addEventListener('change', async () => {
 returnController?.abort();
 returnFailed = false;
 if (!round.checked || !active || !returnContext || Number.isFinite(returnDistance)) {
  draw();
  return;
 }
 const controller = new AbortController();
 returnController = controller;
 const timeout = setTimeout(() => controller.abort(), 40000);
 draw();
 try {
  const {origin, destination, avoidTolls} = returnContext;
  const result = await root.LapanRouting.request(destination, origin, false, controller.signal,
   false, 'planning', false, active.vehicle, avoidTolls);
  const distance = result.routes[0]?.distance;
  if (!Number.isFinite(distance) || distance <= 0) throw Error('Missing return distance');
  if (returnController === controller) returnDistance = distance;
 } catch {
  if (returnController === controller) returnFailed = true;
 } finally {
  clearTimeout(timeout);
  if (returnController === controller) {
   returnController = null;
   draw();
  }
 }
});

settings.addEventListener('input', () => {
 if (economy.validity.valid && custom.validity.valid && inRange(economy.valueAsNumber, 0.1, 200)) {
  profiles[currentProfile()] = {fuel: type.value, economy: economy.valueAsNumber, custom: custom.valueAsNumber || null};
  try {localStorage.setItem(storageKey, JSON.stringify(profiles))} catch {}
 }
 if (active && !custom.value && !pricesPending && !snapshot) loadPrices();
 draw();
});
for (const id of ['vehicle', 'rvEnabled']) $(id).addEventListener('change', showSettings);
document.addEventListener('DOMContentLoaded', showSettings);
root.LapanI18n?.onChange(draw);
root.LapanRouteFuel = {
 render(route, context) {
  const keepRoundTrip = returnContext && context && active?.vehicle === route?.vehicle &&
   returnContext.avoidTolls === context.avoidTolls &&
   returnContext.origin.every((value, i) => value === context.origin[i]) &&
   returnContext.destination.every((value, i) => value === context.destination[i]);
  if (!keepRoundTrip) {
   returnController?.abort();
   returnController = null;
   returnDistance = undefined;
   returnFailed = false;
   round.checked = false;
  }
  active = route && ['car', 'motorcycle'].includes(route.vehicle) &&
   Number.isFinite(route.distance) && route.distance > 0 ? route : null;
  returnContext = active ? context : null;
  panel.hidden = !active;
  roundLabel.hidden = !returnContext;
  if (!active) return;
  if (!custom.value && (!snapshot || Date.now() - fetchedAt >= (snapshot.stale ? 60000 : 900000))) loadPrices();
  draw();
 }
};
})(window);
