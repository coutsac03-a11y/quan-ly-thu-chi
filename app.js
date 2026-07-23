// ===================== Data layer =====================
const STORAGE_KEY = "thuchi.transactions.v1";
const THEME_KEY = "thuchi.theme";

const CATEGORIES = {
  income: ["Lương", "Thưởng", "Đầu tư", "Kinh doanh", "Cho vay/Thu nợ", "Khác"],
  expense: ["Ăn uống", "Di chuyển", "Nhà ở", "Hóa đơn & Tiện ích", "Giải trí", "Mua sắm", "Sức khỏe", "Giáo dục", "Khác"],
};

const MONTH_NAMES_SHORT = ["T1","T2","T3","T4","T5","T6","T7","T8","T9","T10","T11","T12"];

function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveTransactions(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

let transactions = loadTransactions();

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ===================== Utils =====================
function formatVND(n) {
  const sign = n < 0 ? "-" : "";
  return sign + Math.abs(Math.round(n)).toLocaleString("vi-VN") + " ₫";
}

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function parseAmountInput(str) {
  const digits = String(str).replace(/[^\d]/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

function formatAmountInput(str) {
  const n = parseAmountInput(str);
  return n ? n.toLocaleString("vi-VN") : "";
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toast.hidden = true; }, 2200);
}

// ===================== Theme =====================
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) document.documentElement.setAttribute("data-theme", saved);
  updateThemeIcon();
  document.getElementById("themeToggle").addEventListener("click", toggleTheme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme")
    || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  updateThemeIcon();
  renderCharts();
}

function updateThemeIcon() {
  const current = document.documentElement.getAttribute("data-theme")
    || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.getElementById("themeToggle").textContent = current === "dark" ? "☀️" : "🌙";
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// ===================== Navigation =====================
function initNav() {
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
  document.querySelectorAll("[data-view-link]").forEach(btn => {
    btn.addEventListener("click", () => switchView(btn.dataset.viewLink));
  });
}

function switchView(view) {
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${view}`));
  if (view === "transactions") renderTransactionsView();
}

// ===================== Period selectors (dashboard) =====================
function initPeriodSelectors() {
  const monthSel = document.getElementById("monthSelect");
  const yearSel = document.getElementById("yearSelect");

  monthSel.innerHTML = MONTH_NAMES_SHORT.map((m, i) => `<option value="${i}">Tháng ${i + 1}</option>`).join("");

  const now = new Date();
  const years = new Set([now.getFullYear()]);
  transactions.forEach(t => years.add(new Date(t.date).getFullYear()));
  const sortedYears = [...years].sort((a, b) => b - a);
  yearSel.innerHTML = sortedYears.map(y => `<option value="${y}">Năm ${y}</option>`).join("");

  monthSel.value = now.getMonth();
  yearSel.value = now.getFullYear();

  monthSel.addEventListener("change", renderDashboard);
  yearSel.addEventListener("change", renderDashboard);
}

function getSelectedPeriod() {
  const month = parseInt(document.getElementById("monthSelect").value, 10);
  const year = parseInt(document.getElementById("yearSelect").value, 10);
  return { month, year };
}

// ===================== Dashboard rendering =====================
let monthlyChart, categoryChart;

function renderDashboard() {
  const { month, year } = getSelectedPeriod();

  const inPeriod = transactions.filter(t => {
    const d = new Date(t.date);
    return d.getMonth() === month && d.getFullYear() === year;
  });

  const totalIncome = inPeriod.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = inPeriod.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const allTimeBalance = transactions.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);

  document.getElementById("totalIncome").textContent = formatVND(totalIncome);
  document.getElementById("totalExpense").textContent = formatVND(totalExpense);
  document.getElementById("totalBalance").textContent = formatVND(totalIncome - totalExpense);
  document.getElementById("allTimeBalance").textContent = formatVND(allTimeBalance);

  renderCharts();
  renderRecentTable();
}

function renderCharts() {
  renderMonthlyChart();
  renderCategoryChart();
}

function renderMonthlyChart() {
  const { year } = getSelectedPeriod();
  const refDate = new Date(year, getSelectedPeriod().month, 1);

  const labels = [];
  const incomeData = [];
  const expenseData = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
    const m = d.getMonth(), y = d.getFullYear();
    labels.push(`${MONTH_NAMES_SHORT[m]}/${String(y).slice(2)}`);
    const inMonth = transactions.filter(t => {
      const td = new Date(t.date);
      return td.getMonth() === m && td.getFullYear() === y;
    });
    incomeData.push(inMonth.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0));
    expenseData.push(inMonth.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0));
  }

  const ctx = document.getElementById("monthlyChart");
  const textColor = cssVar("--text-dim");
  const gridColor = cssVar("--border");

  if (monthlyChart) monthlyChart.destroy();
  monthlyChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Thu", data: incomeData, backgroundColor: cssVar("--income"), borderRadius: 4, maxBarThickness: 26 },
        { label: "Chi", data: expenseData, backgroundColor: cssVar("--expense"), borderRadius: 4, maxBarThickness: 26 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { labels: { color: textColor } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatVND(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: { ticks: { color: textColor }, grid: { display: false } },
        y: {
          ticks: {
            color: textColor,
            callback: (v) => (v >= 1000000 ? (v / 1000000) + "tr" : v.toLocaleString("vi-VN")),
          },
          grid: { color: gridColor },
        },
      },
    },
  });
}

function renderCategoryChart() {
  const { month, year } = getSelectedPeriod();
  const expenses = transactions.filter(t => {
    const d = new Date(t.date);
    return t.type === "expense" && d.getMonth() === month && d.getFullYear() === year;
  });

  const byCategory = {};
  expenses.forEach(t => { byCategory[t.category] = (byCategory[t.category] || 0) + t.amount; });

  const labels = Object.keys(byCategory);
  const data = Object.values(byCategory);

  const wrap = document.getElementById("categoryChart").closest(".chart-box").querySelector(".chart-wrap");
  const emptyHint = document.getElementById("categoryEmpty");

  if (labels.length === 0) {
    wrap.style.display = "none";
    emptyHint.hidden = false;
    if (categoryChart) { categoryChart.destroy(); categoryChart = null; }
    return;
  }
  wrap.style.display = "";
  emptyHint.hidden = true;

  const palette = ["#4f46e5","#0ea5e9","#f59e0b","#dc2626","#16a34a","#a855f7","#ec4899","#0d9488","#64748b"];

  const ctx = document.getElementById("categoryChart");
  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{ data, backgroundColor: labels.map((_, i) => palette[i % palette.length]), borderWidth: 0 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { color: cssVar("--text-dim"), boxWidth: 12, padding: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatVND(ctx.parsed)}` } },
      },
    },
  });
}

function renderRecentTable() {
  const tbody = document.querySelector("#recentTable tbody");
  const empty = document.getElementById("recentEmpty");
  const recent = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date) || b.createdAt - a.createdAt).slice(0, 6);

  if (recent.length === 0) {
    tbody.innerHTML = "";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  tbody.innerHTML = recent.map(t => `
    <tr>
      <td>${formatDateDisplay(t.date)}</td>
      <td><span class="tag ${t.type}">${t.type === "income" ? "Thu" : "Chi"}</span></td>
      <td>${escapeHtml(t.category)}</td>
      <td>${escapeHtml(t.note || "-")}</td>
      <td class="num amount ${t.type}">${t.type === "income" ? "+" : "-"}${formatVND(t.amount)}</td>
    </tr>
  `).join("");
}

function formatDateDisplay(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("vi-VN");
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ===================== Transactions view =====================
function initTransactionsView() {
  document.getElementById("addTxBtn").addEventListener("click", () => openTxModal());

  document.getElementById("searchInput").addEventListener("input", renderTransactionsView);
  document.getElementById("filterType").addEventListener("change", () => {
    populateFilterCategories();
    renderTransactionsView();
  });
  document.getElementById("filterCategory").addEventListener("change", renderTransactionsView);
  document.getElementById("filterMonth").addEventListener("change", renderTransactionsView);
  document.getElementById("clearFilters").addEventListener("click", () => {
    document.getElementById("searchInput").value = "";
    document.getElementById("filterType").value = "all";
    document.getElementById("filterMonth").value = "";
    populateFilterCategories();
    renderTransactionsView();
  });

  populateFilterCategories();
}

function populateFilterCategories() {
  const type = document.getElementById("filterType").value;
  const sel = document.getElementById("filterCategory");
  const cats = type === "income" ? getKnownCategories("income")
    : type === "expense" ? getKnownCategories("expense")
    : [...getKnownCategories("income"), ...getKnownCategories("expense")];
  const uniqueCats = [...new Set(cats)];
  const current = sel.value;
  sel.innerHTML = `<option value="all">Tất cả danh mục</option>` + uniqueCats.map(c => `<option value="${c}">${c}</option>`).join("");
  if (uniqueCats.includes(current)) sel.value = current;
}

function renderTransactionsView() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const type = document.getElementById("filterType").value;
  const category = document.getElementById("filterCategory").value;
  const monthFilter = document.getElementById("filterMonth").value; // "YYYY-MM"

  let filtered = [...transactions];

  if (type !== "all") filtered = filtered.filter(t => t.type === type);
  if (category !== "all") filtered = filtered.filter(t => t.category === category);
  if (monthFilter) filtered = filtered.filter(t => t.date.slice(0, 7) === monthFilter);
  if (search) {
    filtered = filtered.filter(t =>
      (t.note || "").toLowerCase().includes(search) || t.category.toLowerCase().includes(search)
    );
  }

  filtered.sort((a, b) => new Date(b.date) - new Date(a.date) || b.createdAt - a.createdAt);

  const tbody = document.getElementById("txTableBody");
  const empty = document.getElementById("txEmpty");

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  tbody.innerHTML = filtered.map(t => `
    <tr>
      <td>${formatDateDisplay(t.date)}</td>
      <td><span class="tag ${t.type}">${t.type === "income" ? "Thu" : "Chi"}</span></td>
      <td>${escapeHtml(t.category)}</td>
      <td>${escapeHtml(t.note || "-")}</td>
      <td class="num amount ${t.type}">${t.type === "income" ? "+" : "-"}${formatVND(t.amount)}</td>
      <td class="actions">
        <button class="row-btn" data-edit="${t.id}" title="Sửa">✏️</button>
        <button class="row-btn" data-delete="${t.id}" title="Xóa">🗑️</button>
      </td>
    </tr>
  `).join("");

  tbody.querySelectorAll("[data-edit]").forEach(btn => {
    btn.addEventListener("click", () => openTxModal(btn.dataset.edit));
  });
  tbody.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", () => deleteTx(btn.dataset.delete));
  });
}

function deleteTx(id) {
  if (!confirm("Xóa giao dịch này?")) return;
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions(transactions);
  renderTransactionsView();
  renderDashboard();
  initPeriodSelectors();
  showToast("Đã xóa giao dịch");
}

// ===================== Modal =====================
let currentModalType = "expense";

function initModal() {
  document.getElementById("closeModal").addEventListener("click", closeTxModal);
  document.getElementById("cancelModal").addEventListener("click", closeTxModal);
  document.getElementById("txModal").addEventListener("click", (e) => {
    if (e.target.id === "txModal") closeTxModal();
  });

  document.querySelectorAll(".type-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      currentModalType = btn.dataset.type;
      document.querySelectorAll(".type-btn").forEach(b => b.classList.toggle("active", b.dataset.type === currentModalType));
      populateCategorySelect();
    });
  });

  document.getElementById("txAmount").addEventListener("input", (e) => {
    const caret = e.target.selectionStart;
    const before = e.target.value.length;
    e.target.value = formatAmountInput(e.target.value);
    const after = e.target.value.length;
    e.target.selectionStart = e.target.selectionEnd = caret + (after - before);
  });

  document.getElementById("txForm").addEventListener("submit", handleTxSubmit);
}

function getKnownCategories(type) {
  const used = transactions.filter(t => t.type === type).map(t => t.category);
  return [...new Set([...CATEGORIES[type], ...used])];
}

function populateCategorySelect(selectedCategory) {
  const sel = document.getElementById("txCategorySelect");
  const input = document.getElementById("txCategoryInput");
  const datalist = document.getElementById("incomeCategoryList");

  if (currentModalType === "income") {
    sel.hidden = true;
    sel.required = false;
    input.hidden = false;
    input.required = true;
    datalist.innerHTML = getKnownCategories("income").map(c => `<option value="${c}">`).join("");
    input.value = selectedCategory || "";
  } else {
    input.hidden = true;
    input.required = false;
    sel.hidden = false;
    sel.required = true;
    const cats = getKnownCategories("expense");
    if (selectedCategory && !cats.includes(selectedCategory)) cats.push(selectedCategory);
    sel.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join("");
    if (selectedCategory) sel.value = selectedCategory;
  }
}

function getCategoryFieldValue() {
  return currentModalType === "income"
    ? document.getElementById("txCategoryInput").value.trim()
    : document.getElementById("txCategorySelect").value;
}

function openTxModal(id) {
  const form = document.getElementById("txForm");
  form.reset();

  if (id) {
    const t = transactions.find(x => x.id === id);
    if (!t) return;
    document.getElementById("modalTitle").textContent = "Sửa giao dịch";
    document.getElementById("txId").value = t.id;
    currentModalType = t.type;
    document.querySelectorAll(".type-btn").forEach(b => b.classList.toggle("active", b.dataset.type === t.type));
    populateCategorySelect(t.category);
    document.getElementById("txAmount").value = t.amount.toLocaleString("vi-VN");
    document.getElementById("txDate").value = t.date;
    document.getElementById("txNote").value = t.note || "";
  } else {
    document.getElementById("modalTitle").textContent = "Thêm giao dịch";
    document.getElementById("txId").value = "";
    currentModalType = "expense";
    document.querySelectorAll(".type-btn").forEach(b => b.classList.toggle("active", b.dataset.type === "expense"));
    populateCategorySelect();
    document.getElementById("txDate").value = todayISO();
  }

  document.getElementById("txModal").hidden = false;
  document.getElementById("txAmount").focus();
}

function openTxModalPrefill(data) {
  const form = document.getElementById("txForm");
  form.reset();

  document.getElementById("modalTitle").textContent = "Xác nhận giao dịch (AI)";
  document.getElementById("txId").value = "";
  currentModalType = data.type === "income" ? "income" : "expense";
  document.querySelectorAll(".type-btn").forEach(b => b.classList.toggle("active", b.dataset.type === currentModalType));
  populateCategorySelect(data.category || undefined);

  const amount = Math.max(0, Math.round(Number(data.amount) || 0));
  document.getElementById("txAmount").value = amount ? amount.toLocaleString("vi-VN") : "";

  const date = /^\d{4}-\d{2}-\d{2}$/.test(data.date || "") ? data.date : todayISO();
  document.getElementById("txDate").value = date;
  document.getElementById("txNote").value = data.note || "";

  document.getElementById("txModal").hidden = false;
}

function closeTxModal() {
  document.getElementById("txModal").hidden = true;
  if (editingAiReviewIndex !== null) {
    editingAiReviewIndex = null;
    document.getElementById("aiModal").hidden = false;
    renderAiReviewList();
  }
}

function handleTxSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("txId").value;
  const amount = parseAmountInput(document.getElementById("txAmount").value);
  const category = getCategoryFieldValue();
  const date = document.getElementById("txDate").value;
  const note = document.getElementById("txNote").value.trim();

  if (amount <= 0) {
    showToast("Số tiền phải lớn hơn 0");
    return;
  }

  if (!category) {
    showToast("Vui lòng nhập danh mục");
    return;
  }

  if (editingAiReviewIndex !== null) {
    aiPendingTransactions[editingAiReviewIndex] = { type: currentModalType, amount, category, date, note };
    closeTxModal();
    return;
  }

  if (id) {
    const t = transactions.find(x => x.id === id);
    Object.assign(t, { type: currentModalType, amount, category, date, note });
    showToast("Đã cập nhật giao dịch");
  } else {
    transactions.push({ id: uid(), type: currentModalType, amount, category, date, note, createdAt: Date.now() });
    showToast("Đã thêm giao dịch");
  }

  saveTransactions(transactions);
  closeTxModal();
  initPeriodSelectors();
  renderDashboard();
  if (document.getElementById("view-transactions").classList.contains("active")) {
    populateFilterCategories();
    renderTransactionsView();
  }
}

// ===================== Import / Export =====================
function initImportExport() {
  document.getElementById("exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(transactions, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `thuchi-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Đã xuất file sao lưu");
  });

  document.getElementById("importBtn").addEventListener("click", () => {
    document.getElementById("importFile").click();
  });

  document.getElementById("importFile").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data)) throw new Error("invalid");
        const valid = data.every(t => t.id && t.type && typeof t.amount === "number" && t.date && t.category);
        if (!valid) throw new Error("invalid");
        if (!confirm(`Nhập ${data.length} giao dịch? Dữ liệu hiện tại sẽ được thay thế.`)) return;
        transactions = data;
        saveTransactions(transactions);
        initPeriodSelectors();
        renderDashboard();
        populateFilterCategories();
        renderTransactionsView();
        showToast("Đã nhập dữ liệu thành công");
      } catch {
        showToast("File không hợp lệ");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });
}

// ===================== AI quick add (Gemini) =====================
const GEMINI_KEY_STORAGE = "thuchi.geminiApiKey";
const GEMINI_MODEL_STORAGE = "thuchi.geminiModel";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

let aiSelectedImage = null; // { base64, mimeType }
let speechRecognizer = null;
let isListening = false;

function getGeminiKey() {
  return localStorage.getItem(GEMINI_KEY_STORAGE) || "";
}

function setGeminiKey(key) {
  localStorage.setItem(GEMINI_KEY_STORAGE, key);
}

function clearGeminiKeyStorage() {
  localStorage.removeItem(GEMINI_KEY_STORAGE);
}

function getGeminiModel() {
  return localStorage.getItem(GEMINI_MODEL_STORAGE) || DEFAULT_GEMINI_MODEL;
}

function setGeminiModel(model) {
  localStorage.setItem(GEMINI_MODEL_STORAGE, model);
}

function buildGeminiSystemPrompt() {
  const allCats = [...new Set([...CATEGORIES.income, ...CATEGORIES.expense])];
  return `Bạn là trợ lý phân tích giao dịch thu chi cá nhân bằng tiếng Việt.
Hôm nay là ngày ${todayISO()} (định dạng YYYY-MM-DD).
Từ nội dung người dùng cung cấp (văn bản mô tả, hoặc ảnh hóa đơn/biên lai), hãy trích xuất TẤT CẢ các giao dịch riêng biệt được đề cập và trả về DUY NHẤT một JSON ARRAY, không thêm giải thích hay markdown. Mỗi phần tử trong mảng theo đúng schema sau:
{
  "type": "income" hoặc "expense",
  "amount": số tiền VND (số nguyên, không ký hiệu, không dấu phẩy/chấm),
  "category": tên danh mục ngắn gọn tiếng Việt (ưu tiên chọn lại một trong các danh mục sau nếu phù hợp: ${allCats.join(", ")}; nếu không có danh mục nào phù hợp thì tự đặt tên danh mục mới ngắn gọn),
  "date": ngày giao dịch dạng YYYY-MM-DD (suy luận từ các từ như "hôm nay", "hôm qua", "ngày mai"; nếu không rõ thì dùng ngày hôm nay),
  "note": ghi chú ngắn mô tả giao dịch
}
Quy tắc tách giao dịch:
- Nếu người dùng mô tả nhiều khoản thu/chi khác nhau trong cùng một lượt nhập (ví dụ: "sáng ăn phở 30k, trưa ăn cơm 45k, tối đổ xăng 50k" hoặc "hôm nay nhận lương 15 triệu và được thưởng 2 triệu"), hãy TÁCH thành nhiều phần tử riêng trong mảng, mỗi giao dịch một phần tử — không gộp chung.
- Nếu nội dung là ảnh MỘT hóa đơn/biên lai mua sắm, coi đó là MỘT giao dịch duy nhất (lấy tổng tiền thanh toán cuối cùng), type = "expense".
- Nếu chỉ phát hiện một giao dịch, vẫn trả về mảng chỉ có đúng 1 phần tử.
- Nếu không thể xác định được số tiền của một giao dịch, đặt amount = 0 cho giao dịch đó.`;
}

async function callGemini({ text, image }) {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    const err = new Error("Chưa có API key");
    err.code = "NO_KEY";
    throw err;
  }

  const parts = [];
  if (text) parts.push({ text });
  if (image) parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });

  const model = getGeminiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildGeminiSystemPrompt() }] },
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });
  } catch {
    const err = new Error("Không kết nối được tới Gemini. Kiểm tra internet.");
    err.code = "NETWORK_ERROR";
    throw err;
  }

  if (!res.ok) {
    let detail = "";
    try { detail = (await res.json()).error?.message || ""; } catch {}
    let message;
    if (res.status === 400 && /API key/i.test(detail)) {
      message = "API key không hợp lệ.";
    } else if (res.status === 429) {
      message = `Model "${model}" đang hết hạn ngạch miễn phí (429). Bấm ⚙️ và thử đổi sang model khác.`;
    } else {
      message = `Gemini trả lỗi (${res.status}). ${detail}`.trim();
    }
    const err = new Error(message);
    err.code = "API_ERROR";
    throw err;
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) {
    const err = new Error("Gemini không trả về nội dung. Thử lại với mô tả rõ hơn.");
    err.code = "EMPTY_RESPONSE";
    throw err;
  }

  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("Không đọc được kết quả AI trả về. Thử lại.");
    err.code = "PARSE_ERROR";
    throw err;
  }
}

function setAiStatus(msg, isError) {
  const el = document.getElementById("aiStatus");
  if (!msg) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = msg;
  el.classList.toggle("error", !!isError);
}

let aiPendingTransactions = [];
let editingAiReviewIndex = null;

function resetAiModal() {
  document.getElementById("aiInput").value = "";
  setAiStatus("");
  removeAiImage();
  aiPendingTransactions = [];
  document.getElementById("aiReviewSection").hidden = true;
  document.getElementById("aiInputSection").hidden = false;
}

function openAiModal() {
  resetAiModal();
  document.getElementById("aiModal").hidden = false;
}

function closeAiModal() {
  document.getElementById("aiModal").hidden = true;
  stopListening();
}

function fileToCompressedImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được ảnh"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Không đọc được ảnh"));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ base64: dataUrl.split(",")[1], mimeType: "image/jpeg", previewUrl: dataUrl });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function showAiImagePreview(previewUrl) {
  document.getElementById("aiImagePreview").src = previewUrl;
  document.getElementById("aiImagePreviewWrap").hidden = false;
}

function removeAiImage() {
  aiSelectedImage = null;
  document.getElementById("aiImagePreviewWrap").hidden = true;
  document.getElementById("aiImagePreview").src = "";
  document.getElementById("aiImageInput").value = "";
}

function initVoiceInput() {
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = document.getElementById("aiMicBtn");

  if (!SpeechRecognitionCtor) {
    micBtn.disabled = true;
    micBtn.title = "Trình duyệt này không hỗ trợ nhận diện giọng nói";
    return;
  }

  speechRecognizer = new SpeechRecognitionCtor();
  speechRecognizer.lang = "vi-VN";
  speechRecognizer.interimResults = false;
  speechRecognizer.maxAlternatives = 1;

  speechRecognizer.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    const input = document.getElementById("aiInput");
    input.value = input.value ? `${input.value} ${transcript}` : transcript;
  };
  speechRecognizer.onerror = () => {
    setAiStatus("Không nhận diện được giọng nói. Thử lại.", true);
  };
  speechRecognizer.onend = () => {
    isListening = false;
    micBtn.classList.remove("active");
    micBtn.textContent = "🎤 Nói";
  };

  micBtn.addEventListener("click", () => {
    if (isListening) {
      stopListening();
    } else {
      isListening = true;
      micBtn.classList.add("active");
      micBtn.textContent = "🎙️ Đang nghe...";
      setAiStatus("");
      try {
        speechRecognizer.start();
      } catch {
        isListening = false;
      }
    }
  });
}

function stopListening() {
  if (isListening && speechRecognizer) {
    speechRecognizer.stop();
  }
}

async function handleAiSubmit() {
  const text = document.getElementById("aiInput").value.trim();

  if (!text && !aiSelectedImage) {
    setAiStatus("Hãy nhập mô tả, nói, hoặc chọn ảnh hóa đơn trước.", true);
    return;
  }

  if (!getGeminiKey()) {
    setAiStatus("Chưa có Gemini API key. Bấm ⚙️ để thêm key (miễn phí).", true);
    openAiSettingsModal();
    return;
  }

  const btn = document.getElementById("aiSubmitBtn");
  btn.disabled = true;
  setAiStatus("Đang phân tích bằng AI...");

  try {
    const parsed = await callGemini({ text: text || undefined, image: aiSelectedImage || undefined });
    const list = (Array.isArray(parsed) ? parsed : [parsed]).filter(x => x && typeof x === "object");

    if (list.length === 0) {
      setAiStatus("AI không nhận diện được giao dịch nào. Thử mô tả rõ hơn.", true);
      return;
    }

    if (list.length === 1) {
      closeAiModal();
      openTxModalPrefill(list[0]);
      showToast("AI đã điền sẵn thông tin, kiểm tra và lưu lại nhé");
    } else {
      aiPendingTransactions = list;
      showAiReviewList();
    }
  } catch (err) {
    setAiStatus(err.message || "Có lỗi xảy ra, thử lại.", true);
    if (err.code === "NO_KEY") openAiSettingsModal();
  } finally {
    btn.disabled = false;
  }
}

function showAiReviewList() {
  document.getElementById("aiInputSection").hidden = true;
  document.getElementById("aiReviewSection").hidden = false;
  renderAiReviewList();
}

function renderAiReviewList() {
  const list = document.getElementById("aiReviewList");
  const saveBtn = document.getElementById("aiSaveAllBtn");

  if (aiPendingTransactions.length === 0) {
    list.innerHTML = '<div class="empty-hint">Không còn giao dịch nào để lưu.</div>';
    saveBtn.hidden = true;
    return;
  }

  saveBtn.hidden = false;
  saveBtn.textContent = `Lưu tất cả (${aiPendingTransactions.length})`;

  list.innerHTML = aiPendingTransactions.map((item, i) => {
    const type = item.type === "income" ? "income" : "expense";
    const amount = Math.max(0, Math.round(Number(item.amount) || 0));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date : todayISO();
    return `
      <div class="ai-review-item">
        <div class="ai-review-main">
          <span class="tag ${type}">${type === "income" ? "Thu" : "Chi"}</span>
          <span class="ai-review-amount amount ${type}">${type === "income" ? "+" : "-"}${formatVND(amount)}</span>
        </div>
        <div class="ai-review-meta">
          <span>${escapeHtml(item.category || "")}</span>
          <span>${formatDateDisplay(date)}</span>
        </div>
        ${item.note ? `<div class="ai-review-note">${escapeHtml(item.note)}</div>` : ""}
        <div class="ai-review-actions">
          <button type="button" class="row-btn" data-edit-review="${i}" title="Sửa">✏️</button>
          <button type="button" class="row-btn" data-remove-review="${i}" title="Xóa">🗑️</button>
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-edit-review]").forEach(btn => {
    btn.addEventListener("click", () => editAiReviewItem(Number(btn.dataset.editReview)));
  });
  list.querySelectorAll("[data-remove-review]").forEach(btn => {
    btn.addEventListener("click", () => {
      aiPendingTransactions.splice(Number(btn.dataset.removeReview), 1);
      renderAiReviewList();
    });
  });
}

function editAiReviewItem(index) {
  editingAiReviewIndex = index;
  document.getElementById("aiModal").hidden = true;
  openTxModalPrefill(aiPendingTransactions[index]);
  document.getElementById("modalTitle").textContent = "Sửa giao dịch (AI)";
}

function saveAllAiTransactions() {
  if (aiPendingTransactions.length === 0) return;

  let count = 0;
  aiPendingTransactions.forEach(item => {
    const amount = Math.max(0, Math.round(Number(item.amount) || 0));
    const category = (item.category || "").trim();
    if (amount <= 0 || !category) return;
    transactions.push({
      id: uid(),
      type: item.type === "income" ? "income" : "expense",
      amount,
      category,
      date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date : todayISO(),
      note: item.note || "",
      createdAt: Date.now(),
    });
    count++;
  });

  saveTransactions(transactions);
  closeAiModal();
  initPeriodSelectors();
  renderDashboard();
  if (document.getElementById("view-transactions").classList.contains("active")) {
    populateFilterCategories();
    renderTransactionsView();
  }
  showToast(count > 0 ? `Đã thêm ${count} giao dịch` : "Không có giao dịch hợp lệ để lưu");
  aiPendingTransactions = [];
}

function openAiSettingsModal() {
  document.getElementById("geminiKeyInput").value = getGeminiKey();
  document.getElementById("geminiModelInput").value = getGeminiModel();
  document.getElementById("aiSettingsModal").hidden = false;
}

function closeAiSettingsModal() {
  document.getElementById("aiSettingsModal").hidden = true;
}

function initAI() {
  document.getElementById("aiFab").addEventListener("click", openAiModal);
  document.getElementById("closeAiModal").addEventListener("click", closeAiModal);
  document.getElementById("aiModal").addEventListener("click", (e) => {
    if (e.target.id === "aiModal") closeAiModal();
  });

  document.getElementById("aiSubmitBtn").addEventListener("click", handleAiSubmit);

  document.getElementById("aiScanBtn").addEventListener("click", () => {
    document.getElementById("aiImageInput").click();
  });
  document.getElementById("aiImageInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const image = await fileToCompressedImage(file);
      aiSelectedImage = { base64: image.base64, mimeType: image.mimeType };
      showAiImagePreview(image.previewUrl);
      setAiStatus("");
    } catch {
      setAiStatus("Không đọc được ảnh, thử lại.", true);
    }
  });
  document.getElementById("aiRemoveImage").addEventListener("click", removeAiImage);

  document.getElementById("aiSaveAllBtn").addEventListener("click", saveAllAiTransactions);
  document.getElementById("aiReviewBackBtn").addEventListener("click", () => {
    aiPendingTransactions = [];
    document.getElementById("aiReviewSection").hidden = true;
    document.getElementById("aiInputSection").hidden = false;
  });

  document.getElementById("aiSettingsBtn").addEventListener("click", openAiSettingsModal);
  document.getElementById("closeAiSettings").addEventListener("click", closeAiSettingsModal);
  document.getElementById("aiSettingsModal").addEventListener("click", (e) => {
    if (e.target.id === "aiSettingsModal") closeAiSettingsModal();
  });
  document.getElementById("saveGeminiKey").addEventListener("click", () => {
    const key = document.getElementById("geminiKeyInput").value.trim();
    if (!key) {
      showToast("Vui lòng nhập API key");
      return;
    }
    setGeminiKey(key);
    setGeminiModel(document.getElementById("geminiModelInput").value);
    closeAiSettingsModal();
    showToast("Đã lưu cài đặt AI");
  });
  document.getElementById("clearGeminiKey").addEventListener("click", () => {
    clearGeminiKeyStorage();
    document.getElementById("geminiKeyInput").value = "";
    showToast("Đã xóa API key");
  });

  initVoiceInput();
}

// ===================== Init =====================
function init() {
  initTheme();
  initNav();
  initPeriodSelectors();
  initTransactionsView();
  initModal();
  initImportExport();
  initAI();
  renderDashboard();
}

document.addEventListener("DOMContentLoaded", init);
