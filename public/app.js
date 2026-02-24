const form = document.querySelector("#quoteForm");
const measureView = document.querySelector("#measureView");
const statusEl = document.querySelector("#status");
const austromarPriceEl = document.querySelector("#austromarPrice");
const austromarMetaEl = document.querySelector("#austromarMeta");
const pdfPriceEl = document.querySelector("#pdfPrice");
const pdfMetaEl = document.querySelector("#pdfMeta");
const summaryEl = document.querySelector("#summary");

let pdfTariff = null;

const euro = new Intl.NumberFormat("sk-SK", { style: "currency", currency: "EUR" });

function toNumber(value) {
  const n = Number(String(value || "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function calculateMeasureM3(lengthMm, widthMm, heightMm) {
  const m3 = (lengthMm * widthMm * heightMm) / 1_000_000_000;
  return m3 > 0 ? m3 : 0;
}

function zipToInt(zip) {
  const digits = String(zip).replace(/\D/g, "");
  if (!digits) return NaN;
  return Number(digits);
}

function findZone(zip, zones) {
  const zipInt = zipToInt(zip);
  if (!Number.isFinite(zipInt)) return null;
  return zones.find((zone) => {
    const from = Number(zone.from);
    const to = Number(zone.to);
    return zipInt >= from && zipInt <= to;
  }) || null;
}

function computePdfPrice(tariff, { zip, weight, measure }) {
  const divisor = Number(tariff?.meta?.volumeDivisor || 333);
  const volumetricWeight = measure * divisor;
  const billedWeight = Math.max(weight, volumetricWeight);

  const zone = findZone(zip, tariff.zipZones || []);
  if (!zone) {
    throw new Error("ZIP nie je pokrytý v PDF tarife.");
  }

  const zoneRates = (tariff.ratesByZone || []).find((entry) => entry.zone === zone.zone);
  if (!zoneRates) {
    throw new Error(`Chýba cenník pre zónu ${zone.zone}.`);
  }

  const row = (zoneRates.breaks || []).find((entry) => billedWeight <= Number(entry.maxKg));
  if (!row) {
    throw new Error("Pre danú váhu nie je definovaný tarifný riadok.");
  }

  let basePrice = 0;
  if (Number.isFinite(Number(row.eur))) {
    basePrice = Number(row.eur);
  } else if (Number.isFinite(Number(row.eurPerKg))) {
    const calc = billedWeight * Number(row.eurPerKg);
    basePrice = Math.max(calc, Number(row.baseEur || 0));
  } else {
    throw new Error("Neplatný riadok tarify (chýba eur alebo eurPerKg).");
  }

  const minimum = Number(tariff.minimumEur || 0);
  const surchargePct = Number(tariff.fuelSurchargePercent || 0);
  const subtotal = Math.max(basePrice, minimum);
  const total = subtotal * (1 + surchargePct / 100);

  return {
    total,
    billedWeight,
    volumetricWeight,
    zone: zone.zone,
    surchargePct
  };
}

async function loadPdfTariff() {
  try {
    const custom = await fetch("tariff-zberna-2025.json", { cache: "no-store" });
    if (custom.ok) {
      return await custom.json();
    }
  } catch {}

  const sample = await fetch("tariff-zberna-2025.example.json", { cache: "no-store" });
  return sample.json();
}

function renderMeasure() {
  const data = new FormData(form);
  const length = toNumber(data.get("length"));
  const width = toNumber(data.get("width"));
  const height = toNumber(data.get("height"));
  const m3 = calculateMeasureM3(length, width, height);
  measureView.value = m3 ? m3.toFixed(3) : "";
}

["input", "change"].forEach((eventName) => {
  form.addEventListener(eventName, renderMeasure);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  statusEl.textContent = "Počítam ceny...";
  summaryEl.textContent = "Prebieha výpočet.";

  const data = new FormData(form);
  const zip = String(data.get("zip") || "").trim();
  const weight = toNumber(data.get("weight"));
  const length = toNumber(data.get("length"));
  const width = toNumber(data.get("width"));
  const height = toNumber(data.get("height"));
  const country = String(data.get("country") || "SK");
  const cfsId = String(data.get("cfsId") || "4");

  const measure = calculateMeasureM3(length, width, height);
  measureView.value = measure.toFixed(3);

  if (!zip || weight <= 0 || measure <= 0) {
    statusEl.textContent = "Skontroluj vstupy (ZIP, hmotnosť, rozmery).";
    return;
  }

  try {
    const [austromarResp] = await Promise.all([
      fetch("/api/austromar-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zip, weight, measure: Number(measure.toFixed(3)), country, cfsId })
      })
    ]);

    if (!austromarResp.ok) {
      const err = await austromarResp.json().catch(() => ({}));
      throw new Error(err.error || "Austromar výpočet zlyhal.");
    }

    const austromar = await austromarResp.json();
    const pdf = computePdfPrice(pdfTariff, { zip, weight, measure });

    austromarPriceEl.textContent = `${euro.format(austromar.total)} (${austromar.currency})`;
    austromarMetaEl.textContent = `${austromar.quoteId ? `Quote: ${austromar.quoteId}, ` : ""}${country}, CFS ${cfsId}, ZIP ${zip}`;

    pdfPriceEl.textContent = euro.format(pdf.total);
    pdfMetaEl.textContent = `Zóna ${pdf.zone}, účtovaná váha ${pdf.billedWeight.toFixed(1)} kg (objemová ${pdf.volumetricWeight.toFixed(1)} kg)`;

    const delta = austromar.total - pdf.total;
    if (delta > 0) {
      summaryEl.textContent = `Výhodnejší je PDF zdroj o ${euro.format(Math.abs(delta))}.`;
    } else if (delta < 0) {
      summaryEl.textContent = `Výhodnejší je Austromar o ${euro.format(Math.abs(delta))}.`;
    } else {
      summaryEl.textContent = "Oba zdroje majú rovnakú cenu.";
    }

    statusEl.textContent = "Hotovo.";
  } catch (error) {
    statusEl.textContent = `Chyba: ${String(error.message || error)}`;
  }
});

(async function init() {
  pdfTariff = await loadPdfTariff();
  renderMeasure();
})();
