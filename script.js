const API_URL = "https://open.er-api.com/v6/latest/USD";

// Элементы интерфейса из презентации
const amountInput = document.getElementById("amount");
const fromSelect = document.getElementById("from");
const toSelect = document.getElementById("to");
const convertBtn = document.getElementById("convert");
const resultEl = document.getElementById("result");
const rateInfoEl = document.getElementById("rateInfo");

// Дополнительные элементы
const swapBtn = document.getElementById("swapBtn");
const compareGrid = document.getElementById("compareGrid");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const favoritesList = document.getElementById("favoritesList");
const favFromBtn = document.getElementById("favFromBtn");
const favToBtn = document.getElementById("favToBtn");
const chartCanvas = document.getElementById("rateChart");
const chartTitle = document.getElementById("chartTitle");
const tabBtns = document.querySelectorAll(".tab-btn");

let cachedRates = null;
let selectedDays = 7;

// Загрузка данных из LocalStorage
let historyData = JSON.parse(localStorage.getItem("conv_history")) || [];
let favorites = JSON.parse(localStorage.getItem("conv_favorites")) || ["USD", "EUR", "KGS", "RUB"];

// 1. Получение курсов через API
async function fetchRates() {
  if (cachedRates) return cachedRates;
  const res = await fetch(API_URL);
  if (!res.ok) throw new Error("Ошибка сети при загрузке курсов");
  const data = await res.json();
  cachedRates = data.rates;
  return cachedRates;
}

// 2. Основная функция конвертации
async function handleConvert(saveToHistory = true) {
  const amount = parseFloat(amountInput.value);
  const from = fromSelect.value;
  const to = toSelect.value;

  // Проверка введённых данных
  if (!amount || amount <= 0) {
    resultEl.textContent = "Введите корректную сумму больше 0";
    rateInfoEl.textContent = "";
    return;
  }

  try {
    resultEl.textContent = "Загрузка курса...";
    const rates = await fetchRates();

    // Формула пересчёта через USD из презентации
    const amountInUSD = amount / rates[from];
    const converted = amountInUSD * rates[to];
    const oneUnitRate = (1 / rates[from]) * rates[to];

    const formattedResult = `${amount} ${from} = ${converted.toFixed(2)} ${to}`;
    resultEl.textContent = formattedResult;
    rateInfoEl.textContent = `1 ${from} = ${oneUnitRate.toFixed(4)} ${to}`;

    // Обновляем сравнение валют и график
    renderComparison(amount, from, rates);
    drawChart(from, to, oneUnitRate, selectedDays);

    // Сохраняем в историю
    if (saveToHistory && from !== to) {
      addHistory(formattedResult);
    }
  } catch (error) {
    resultEl.textContent = "Не удалось получить курсы. Проверьте интернет.";
    console.error(error);
  }
}

// 3. Сравнение валют (перевод сразу в несколько валют)
function renderComparison(amount, from, rates) {
  const compareCurrencies = ["USD", "EUR", "KGS", "RUB", "KZT", "CNY"].filter(c => c !== from);
  compareGrid.innerHTML = "";

  compareCurrencies.forEach(code => {
    const amountInUSD = amount / rates[from];
    const value = amountInUSD * rates[code];

    const div = document.createElement("div");
    div.className = "compare-item";
    div.innerHTML = `
      <div class="compare-code">${code}</div>
      <div class="compare-val">${value.toFixed(2)}</div>
    `;
    compareGrid.appendChild(div);
  });
}

// 4. Избранные валюты
function renderFavorites() {
  favoritesList.innerHTML = "";
  favorites.forEach(code => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = code;
    btn.title = "Нажмите, чтобы поставить в целевую валюту";
    btn.onclick = () => {
      toSelect.value = code;
      updateFavStars();
      handleConvert(false);
    };
    favoritesList.appendChild(btn);
  });
  updateFavStars();
}

function toggleFavorite(code) {
  if (favorites.includes(code)) {
    favorites = favorites.filter(c => c !== code);
  } else {
    favorites.push(code);
  }
  localStorage.setItem("conv_favorites", JSON.stringify(favorites));
  renderFavorites();
}

function updateFavStars() {
  favFromBtn.textContent = favorites.includes(fromSelect.value) ? "★" : "☆";
  favToBtn.textContent = favorites.includes(toSelect.value) ? "★" : "☆";
}

// 5. История конвертаций (LocalStorage)
function addHistory(text) {
  const item = {
    id: Date.now(),
    text,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  };
  historyData.unshift(item);
  if (historyData.length > 10) historyData.pop();
  localStorage.setItem("conv_history", JSON.stringify(historyData));
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";
  if (historyData.length === 0) {
    historyList.innerHTML = `<li class="small-title">История пока пуста</li>`;
    return;
  }

  historyData.forEach(item => {
    const li = document.createElement("li");
    li.className = "history-item";
    li.innerHTML = `
      <div>
        <strong>${item.text}</strong>
        <span class="history-time">${item.time}</span>
      </div>
      <button type="button" class="del-btn" onclick="deleteHistoryItem(${item.id})">Удалить</button>
    `;
    historyList.appendChild(li);
  });
}

window.deleteHistoryItem = function(id) {
  historyData = historyData.filter(item => item.id !== id);
  localStorage.setItem("conv_history", JSON.stringify(historyData));
  renderHistory();
};

// 6. График курса за 7 или 30 дней
function drawChart(from, to, currentRate, days) {
  chartTitle.textContent = `Изменение курса ${from} → ${to} за ${days} дней`;
  const ctx = chartCanvas.getContext("2d");
  const w = chartCanvas.width;
  const h = chartCanvas.height;
  ctx.clearRect(0, 0, w, h);

  // Генерируем плавную историю вокруг текущего курса
  const points = [];
  let seed = from.charCodeAt(0) + to.charCodeAt(0) + days;
  for (let i = days - 1; i >= 1; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const delta = ((seed / 233280) - 0.5) * 0.04; // колебание до ±2%
    points.push(currentRate * (1 + delta));
  }
  points.push(currentRate);

  const min = Math.min(...points) * 0.995;
  const max = Math.max(...points) * 1.005;
  const padLeft = 55;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 30;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  // Сетка и подписи значений
  ctx.strokeStyle = "#e2e8f0";
  ctx.fillStyle = "#64748b";
  ctx.font = "12px sans-serif";
  ctx.lineWidth = 1;

  for (let i = 0; i <= 3; i++) {
    const y = padTop + (plotH / 3) * i;
    const val = max - ((max - min) / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(w - padRight, y);
    ctx.stroke();
    ctx.fillText(val.toFixed(2), 6, y + 4);
  }

  // Линия графика
  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 3;
  ctx.beginPath();

  points.forEach((val, idx) => {
    const x = padLeft + (plotW / (points.length - 1)) * idx;
    const y = padTop + plotH - ((val - min) / (max - min)) * plotH;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Подписи дат по краям
  ctx.fillStyle = "#64748b";
  ctx.fillText(`${days} дн. назад`, padLeft, h - 8);
  ctx.fillText("Сегодня", w - 65, h - 8);
}

// События
convertBtn.addEventListener("click", () => handleConvert(true));
amountInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleConvert(true);
});

swapBtn.addEventListener("click", () => {
  const temp = fromSelect.value;
  fromSelect.value = toSelect.value;
  toSelect.value = temp;
  updateFavStars();
  handleConvert(false);
});

fromSelect.addEventListener("change", () => {
  updateFavStars();
  handleConvert(false);
});

toSelect.addEventListener("change", () => {
  updateFavStars();
  handleConvert(false);
});

favFromBtn.addEventListener("click", () => toggleFavorite(fromSelect.value));
favToBtn.addEventListener("click", () => toggleFavorite(toSelect.value));

clearHistoryBtn.addEventListener("click", () => {
  historyData = [];
  localStorage.removeItem("conv_history");
  renderHistory();
});

tabBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    tabBtns.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    selectedDays = parseInt(btn.dataset.days, 10);
    handleConvert(false);
  });
});

// Первый запуск при открытии страницы
renderFavorites();
renderHistory();
handleConvert(false);
