const fuelPriceFeed = 'https://storage.data.gov.my/commodities/fuelprice.csv';
const fuelPriceFields = ['ron95', 'ron95_budi95', 'ron97', 'diesel', 'diesel_eastmsia'];
let fuelPriceSnapshot;
let fuelPriceRefresh;
let fuelPriceRetryAfter = 0;
let fuelPriceStale = false;

export function parseFuelPrices(csv, today) {
 const [header, ...rows] = csv.trim().split(/\r?\n/);
 const columns = header.replace(/^\uFEFF/, '').split(',');
 const dateIndex = columns.indexOf('date');
 const typeIndex = columns.indexOf('series_type');
 if (dateIndex < 0 || typeIndex < 0) throw Error('Invalid fuel price dataset');
 let latest;
 for (const row of rows) {
  const cells = row.split(',');
  const date = cells[dateIndex];
  if (cells[typeIndex] !== 'level' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date > today || (latest && date <= latest.effectiveDate)) continue;
  const prices = {};
  for (const field of fuelPriceFields) {
   const value = Number(cells[columns.indexOf(field)]);
   if (Number.isFinite(value) && value > 0) prices[field] = value;
  }
  if (Object.keys(prices).length) latest = {effectiveDate: date, prices};
 }
 if (!latest) throw Error('No published fuel prices');
 return latest;
}

export async function fuelPrices(request) {
 if (request.method !== 'GET') return new Response(null, {status: 405, headers: {Allow: 'GET'}});
 if (Date.now() >= fuelPriceRetryAfter) {
  fuelPriceRefresh ??= (async () => {
   try {
    const response = await fetch(fuelPriceFeed, {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw Error('Fuel price feed unavailable');
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    fuelPriceSnapshot = parseFuelPrices(await response.text(), today);
    fuelPriceRetryAfter = Date.now() + 3600000;
    fuelPriceStale = false;
   } catch {
    fuelPriceRetryAfter = Date.now() + 60000;
    fuelPriceStale = true;
   }
  })().finally(() => {fuelPriceRefresh = undefined});
 }
 await fuelPriceRefresh;
 if (!fuelPriceSnapshot) return Response.json({error: 'Fuel prices unavailable'}, {status: 503});
 return Response.json({...fuelPriceSnapshot, stale: fuelPriceStale}, {
  headers: {'Cache-Control': fuelPriceStale ? 'public, max-age=60' : 'public, max-age=900'},
 });
}
