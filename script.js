/* ── Configuration ─────────────────────────────────────────── */

const CURRENCIES = [
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "CAD", name: "Canadian Dollar", symbol: "CA$" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥" },
  { code: "MAD", name: "Moroccan Dirham", symbol: "DH" },
];

const EXCHANGE_API_URL = "https://open.er-api.com/v6/latest/";

/* ── DOM Elements ──────────────────────────────────────────── */

const currencySelect = document.getElementById("currency");
const convertToSelect = document.getElementById("convert-to");
const billPrefixEl = document.getElementById("bill-prefix");
const billInput = document.getElementById("bill");
const tipInput = document.getElementById("tip");
const peopleInput = document.getElementById("people");
const ratesStatusEl = document.getElementById("rates-status");
const tipAmountEl = document.getElementById("tip-amount");
const totalAmountEl = document.getElementById("total-amount");
const perPersonAmountEl = document.getElementById("per-person-amount");
const convertRowEl = document.getElementById("convert-row");
const convertLabelEl = document.getElementById("convert-label");
const convertedTotalEl = document.getElementById("converted-total");

/* ── State ─────────────────────────────────────────────────── */

let exchangeRates = null;
let ratesBase = null;
let ratesUpdatedAt = null;
let ratesStatus = "idle";
let ratesController = null;

/* ── Currency Helpers ──────────────────────────────────────── */

function getCurrency(code) {
  return CURRENCIES.find((currency) => currency.code === code) || CURRENCIES[0];
}

function populateCurrencySelects() {
  const options = CURRENCIES.map(
    (currency) => `<option value="${currency.code}">${currency.code} — ${currency.name}</option>`
  ).join("");

  currencySelect.innerHTML = options;
  convertToSelect.innerHTML = options;
  currencySelect.value = "USD";
  convertToSelect.value = "EUR";
}

function formatCurrency(amount, currencyCode) {
  const fractionDigits = currencyCode === "JPY" ? 0 : 2;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount);
}

function updateBillPrefix() {
  const currency = getCurrency(currencySelect.value);
  billPrefixEl.textContent = currency.symbol;

  const isWide = currency.symbol.length > 1;
  billInput.classList.toggle("wide-prefix", isWide);
}

/* ── Exchange Rates ────────────────────────────────────────── */

function setRatesStatus(status, message = "") {
  ratesStatus = status;

  if (!message) {
    ratesStatusEl.hidden = true;
    ratesStatusEl.textContent = "";
    ratesStatusEl.className = "rates-status";
    return;
  }

  ratesStatusEl.hidden = false;
  ratesStatusEl.textContent = message;
  ratesStatusEl.className = `rates-status ${status}`;
}

async function fetchExchangeRates(baseCurrency) {
  if (ratesController) {
    ratesController.abort();
  }

  ratesController = new AbortController();
  setRatesStatus("loading", "Fetching live exchange rates...");

  try {
    const response = await fetch(`${EXCHANGE_API_URL}${baseCurrency}`, {
      signal: ratesController.signal,
    });

    if (!response.ok) {
      throw new Error("Network response was not ok");
    }

    const data = await response.json();

    if (data.result !== "success" || !data.rates) {
      throw new Error("Invalid API response");
    }

    exchangeRates = data.rates;
    ratesBase = baseCurrency;
    ratesUpdatedAt = data.time_last_update_utc || null;
    setRatesStatus("success", ratesUpdatedAt
      ? `Rates updated ${new Date(ratesUpdatedAt).toLocaleString()}`
      : "Live exchange rates loaded");
  } catch (error) {
    if (error.name === "AbortError") {
      return;
    }

    exchangeRates = null;
    ratesBase = null;
    ratesUpdatedAt = null;
    setRatesStatus("error", "Unable to load exchange rates. Showing amounts in bill currency only.");
  } finally {
    ratesController = null;
    calculate();
  }
}

function getConvertedAmount(amount, fromCurrency, toCurrency) {
  if (fromCurrency === toCurrency) {
    return null;
  }

  if (ratesStatus !== "success" || ratesBase !== fromCurrency || !exchangeRates) {
    return undefined;
  }

  const rate = exchangeRates[toCurrency];
  if (!rate) {
    return undefined;
  }

  return amount * rate;
}

/* ── Input Validation ──────────────────────────────────────── */

function sanitizeInputs() {
  if (billInput.value !== "" && parseFloat(billInput.value) < 0) {
    billInput.value = "0";
  }

  if (tipInput.value !== "" && parseFloat(tipInput.value) < 0) {
    tipInput.value = "0";
  }

  const people = parseInt(peopleInput.value, 10);
  if (peopleInput.value !== "" && (isNaN(people) || people < 1)) {
    peopleInput.value = "1";
  }
}

/* ── Calculations & UI Updates ─────────────────────────────── */

function updateConversionDisplay(totalAmount, billCurrency, convertToCurrency) {
  if (billCurrency === convertToCurrency) {
    convertRowEl.hidden = true;
    return;
  }

  convertRowEl.hidden = false;
  convertLabelEl.textContent = `Converted Total (${convertToCurrency})`;
  convertedTotalEl.className = "result-value convert";

  if (ratesStatus === "loading") {
    convertedTotalEl.textContent = "Loading...";
    convertedTotalEl.className = "result-value loading-text";
    return;
  }

  const convertedTotal = getConvertedAmount(totalAmount, billCurrency, convertToCurrency);

  if (convertedTotal === undefined) {
    convertedTotalEl.textContent = "Unavailable";
    convertedTotalEl.className = "result-value error-text";
    return;
  }

  convertedTotalEl.textContent = formatCurrency(convertedTotal, convertToCurrency);
}

function calculate() {
  sanitizeInputs();

  const billCurrency = currencySelect.value;
  const convertToCurrency = convertToSelect.value;
  const bill = Math.max(0, parseFloat(billInput.value) || 0);
  const tipPercent = Math.max(0, parseFloat(tipInput.value) || 0);
  const people = Math.max(1, parseInt(peopleInput.value, 10) || 1);

  const tipAmount = bill * (tipPercent / 100);
  const totalAmount = bill + tipAmount;
  const perPersonAmount = totalAmount / people;

  tipAmountEl.textContent = formatCurrency(tipAmount, billCurrency);
  totalAmountEl.textContent = formatCurrency(totalAmount, billCurrency);
  perPersonAmountEl.textContent = formatCurrency(perPersonAmount, billCurrency);
  updateConversionDisplay(totalAmount, billCurrency, convertToCurrency);
}

/* ── Event Listeners ───────────────────────────────────────── */

billInput.addEventListener("input", calculate);
tipInput.addEventListener("input", calculate);
peopleInput.addEventListener("input", calculate);

currencySelect.addEventListener("change", () => {
  updateBillPrefix();
  fetchExchangeRates(currencySelect.value);
});

convertToSelect.addEventListener("change", calculate);

/* ── Initialize ──────────────────────────────────────────────── */

populateCurrencySelects();
updateBillPrefix();
fetchExchangeRates(currencySelect.value);
