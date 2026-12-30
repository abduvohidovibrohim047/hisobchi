let data = { orders: [], expenses: [] };
const $ = selector => document.querySelector(selector);
const money = n => new Intl.NumberFormat("uz-UZ").format(Math.round(Number(n) || 0)) + " so‘m";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toLocalISO = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
const todayISO = () => toLocalISO(new Date());

async function api(path, options = {}) {
  if (window.location.hostname.endsWith("github.io")) {
    const storageKey = "hisobchi_github_pages_v1";
    const getLocalData = () => {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey) || '{"orders":[],"expenses":[]}');
        return {
          orders: Array.isArray(stored.orders) ? stored.orders : [],
          expenses: Array.isArray(stored.expenses) ? stored.expenses : []
        };
      } catch {
        return { orders: [], expenses: [] };
      }
    };
    const setLocalData = value => localStorage.setItem(storageKey, JSON.stringify(value));
    const method = options.method || "GET";
    if (path === "/api/login" && method === "POST") {
      const body = options.body ? JSON.parse(options.body) : {};
      if ((body.login === "admin" || body.login === "admin@hisobchi.uz") && body.password === "admin123") {
        return { ok: true, name: "Administrator" };
      }
      throw new Error("Login yoki parol noto'g'ri.");
    }
    if (path === "/api/state" && method === "GET") return getLocalData();

    const body = options.body ? JSON.parse(options.body) : {};
    const localData = getLocalData();
    if (path === "/api/orders" && method === "POST") {
      const order = {
        id: Date.now(),
        name: String(body.name).trim(),
        phone: String(body.phone).trim(),
        product: String(body.product).trim(),
        quantity: Number(body.quantity),
        price: Number(body.price),
        total: Math.round(Number(body.quantity) * Number(body.price)),
        note: String(body.note || "").trim(),
        date: body.date || todayISO(),
        status: "Yangi"
      };
      localData.orders.push(order);
      setLocalData(localData);
      return order;
    }
    const statusMatch = path.match(/^\/api\/orders\/(\d+)\/status$/);
    if (statusMatch && method === "PATCH") {
      const order = localData.orders.find(item => item.id === Number(statusMatch[1]));
      if (!order) throw new Error("Buyurtma topilmadi.");
      const allowedStatuses = ["Yangi", "Jarayonda", "Bajarildi", "Bekor qilindi"];
      if (!allowedStatuses.includes(body.status)) throw new Error("Noto'g'ri holat.");
      order.status = body.status;
      setLocalData(localData);
      return order;
    }
    const orderMatch = path.match(/^\/api\/orders\/(\d+)$/);
    if (orderMatch && method === "PATCH") {
      const order = localData.orders.find(item => item.id === Number(orderMatch[1]));
      if (!order) throw new Error("Buyurtma topilmadi.");
      const name = String(body.name ?? order.name).trim();
      const phone = String(body.phone ?? order.phone).trim();
      const product = String(body.product ?? order.product).trim();
      const quantity = Number(body.quantity ?? order.quantity);
      const price = Number(body.price ?? order.price);
      if (!name || !phone || !product || !Number.isFinite(quantity) || quantity <= 0 ||
          !Number.isFinite(price) || price < 0) throw new Error("Buyurtma maydonlarini tekshiring.");
      Object.assign(order, {
        name, phone, product, quantity, price,
        total: Math.round(quantity * price),
        note: String(body.note ?? order.note ?? "").trim(),
        date: String(body.date || order.date)
      });
      setLocalData(localData);
      return order;
    }
    if (orderMatch && method === "DELETE") {
      const before = localData.orders.length;
      localData.orders = localData.orders.filter(item => item.id !== Number(orderMatch[1]));
      if (localData.orders.length === before) throw new Error("Buyurtma topilmadi.");
      setLocalData(localData);
      return null;
    }
    if (path === "/api/expenses" && method === "POST") {
      const expense = { id: Date.now(), title: String(body.title).trim(), amount: Number(body.amount), date: body.date || todayISO() };
      localData.expenses.push(expense);
      setLocalData(localData);
      return expense;
    }
    const expenseMatch = path.match(/^\/api\/expenses\/(\d+)$/);
    if (expenseMatch && method === "DELETE") {
      localData.expenses = localStorageData(localData.expenses, Number(expenseMatch[1]));
      setLocalData(localData);
      return null;
    }
    if (expenseMatch && method === "PATCH") {
      const expense = localData.expenses.find(item => item.id === Number(expenseMatch[1]));
      if (!expense) throw new Error("Xarajat topilmadi.");
      const title = String(body.title ?? expense.title).trim();
      const amount = Number(body.amount ?? expense.amount);
      if (!title || !Number.isFinite(amount) || amount <= 0) {
        throw new Error("Xarajat maydonlarini tekshiring.");
      }
      Object.assign(expense, {
        title,
        amount,
        date: String(body.date || expense.date)
      });
      setLocalData(localData);
      return expense;
    }
  }
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Server bilan aloqa xatosi.");
  }
  return response.status === 204 ? null : response.json();
}

function localStorageData(expenses, id) {
  return expenses.filter(item => item.id !== id);
}

async function loadData() {
  try {
    data = await api("/api/state");
    render();
  } catch (error) {
    toast(error.message);
  }
}

function seedDemoData() {
  if (!window.location.hostname.endsWith("github.io")) return;
  const storageKey = "hisobchi_github_pages_v1";
  const seedKey = "hisobchi_demo_seeded_v1";
  try {
    const existing = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (existing && Array.isArray(existing.orders) && Array.isArray(existing.expenses)) {
      localStorage.setItem(seedKey, "true");
      return;
    }
    const today = new Date();
    const iso = offset => {
      const date = new Date(today);
      date.setDate(date.getDate() - offset);
      return toLocalISO(date);
    };
    const customers = [
      ["Dilshod Karimov", "+998 90 123 45 67"],
      ["Malika Rahimova", "+998 91 234 56 78"],
      ["Sardor Ismoilov", "+998 93 345 67 89"],
      ["Nodira Ahmedova", "+998 94 456 78 90"],
      ["Jamshid Usmonov", "+998 95 567 89 01"],
      ["Aziza Karimova", "+998 97 678 90 12"],
      ["Bekzod Tursunov", "+998 99 789 01 23"],
      ["Madina Aliyeva", "+998 88 890 12 34"],
      ["Shahzod Nabiyev", "+998 90 765 43 21"],
      ["Gulnoza Mirzayeva", "+998 91 654 32 10"],
      ["Akmal Raximov", "+998 93 543 21 09"],
      ["Zarina Sobirova", "+998 94 432 10 98"],
      ["Bobur Qodirov", "+998 95 321 09 87"],
      ["Kamola Yusufova", "+998 97 210 98 76"],
      ["Diyorbek Sattorov", "+998 99 109 87 65"],
      ["Rayhona Xolmirzayeva", "+998 88 098 76 54"]
    ];
    const products = [
      ["Korporativ sayt", 1850000],
      ["Mobil ilova", 3200000],
      ["Brend identikasi", 950000],
      ["Onlayn do‘kon", 2750000],
      ["CRM tizimi", 4200000],
      ["SEO xizmati", 650000],
      ["Landing sahifa", 780000],
      ["Telegram bot", 1250000],
      ["Tizim integratsiyasi", 2100000],
      ["UI/UX dizayn", 1450000]
    ];
    const statuses = ["Yangi", "Jarayonda", "Bajarildi", "Bajarildi", "Bajarildi", "Bekor qilindi"];
    const notes = ["Mijoz talabiga ko‘ra", "Shartnoma bo‘yicha", "Tezkor loyiha", "Davr uchun paket", "Boshlang‘ich etap"];
    let randomSeed = 2026;
    const random = () => {
      randomSeed = (randomSeed * 9301 + 49297) % 233280;
      return randomSeed / 233280;
    };
    const orders = Array.from({ length: 24 }, (_, index) => {
      const customer = customers[Math.floor(random() * customers.length)];
      const product = products[Math.floor(random() * products.length)];
      const quantity = product[0].includes("SEO") ? 1 + Math.floor(random() * 4) : 1;
      const offset = Math.floor(random() * 45);
      const price = product[1] + Math.floor(random() * 6) * 100000;
      return {
        id: 3000 + index,
        name: customer[0],
        phone: customer[1],
        product: product[0],
        quantity,
        price,
        total: quantity * price,
        note: notes[Math.floor(random() * notes.length)],
        date: iso(offset),
        status: statuses[Math.floor(random() * statuses.length)]
      };
    }).sort((a, b) => b.date.localeCompare(a.date));

    const expenseTitles = ["Reklama byudjeti", "Dizayner to‘lovi", "Server va domen", "Ofis xarajatlari", "Mijoz uchrashuvi", "Dasturchi to‘lovi", "Marketing materiali", "Transport xarajati"];
    const expenses = Array.from({ length: 18 }, (_, index) => ({
      id: 4000 + index,
      title: expenseTitles[Math.floor(random() * expenseTitles.length)],
      amount: 150000 + Math.floor(random() * 16) * 100000,
      date: iso(Math.floor(random() * 45))
    })).sort((a, b) => b.date.localeCompare(a.date));
    localStorage.setItem(storageKey, JSON.stringify({ orders, expenses }));
    localStorage.setItem(seedKey, "true");
  } catch {}
}

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2400);
}

function sums() {
  const revenue = data.orders.filter(o => o.status === "Bajarildi").reduce((a, o) => a + o.total, 0);
  const expenses = data.expenses.reduce((a, e) => a + e.amount, 0);
  return { revenue, expenses, profit: revenue - expenses, done: data.orders.filter(o => o.status === "Bajarildi").length };
}

function statusClass(s) {
  return s === "Bajarildi" ? "status-bajarildi" : s === "Jarayonda" ? "status-jarayonda" : s === "Bekor qilindi" ? "status-bekor" : "status-yangi";
}
function statusHTML(s) { return `<span class="status ${statusClass(s)}">${esc(s)}</span>`; }
function dateFmt(d) {
  if (!d) return "—";
  return new Date(d + "T00:00:00").toLocaleDateString("uz-UZ");
}

function render() {
  const t = sums();
  $("#statRevenue").textContent = money(t.revenue);
  $("#statOrders").textContent = data.orders.length;
  $("#statExpenses").textContent = money(t.expenses);
  $("#statProfit").textContent = money(t.profit);
  $("#summaryProfit").textContent = money(t.profit);
  $("#summaryRevenue").textContent = money(t.revenue);
  $("#summaryExpenses").textContent = money(t.expenses);
  const max = Math.max(t.revenue, t.expenses, 1);
  $("#revenueBar").style.width = (t.revenue / max * 100) + "%";
  $("#expenseBar").style.width = (t.expenses / max * 100) + "%";
  $("#navOrderCount").textContent = data.orders.length;
  $("#expenseTotalPage").textContent = money(t.expenses);
  $("#reportRevenue").textContent = money(t.revenue);
  $("#reportExpenses").textContent = money(t.expenses);
  $("#reportProfit").textContent = money(t.profit);
  $("#reportDone").textContent = t.done;
  const newOrders = data.orders.filter(order => order.status === "Yangi").length;
  $("#orderTrend").textContent = `${newOrders} yangi`;
  $("#profitTrend").textContent = t.profit >= 0 ? "Ijobiy" : "Xarajat yuqori";
  $("#profitTrend").className = "stat-trend " + (t.profit >= 0 ? "positive" : "negative");
  $("#revenueTrend").textContent = t.done ? `${t.done} bajarildi` : "Faol";
  $("#expenseTrend").textContent = data.expenses.length ? `${data.expenses.length} yozuv` : "Jami";
  renderInsights();
  renderAnalytics();
  renderOrders();
  renderCustomers();
  renderExpenses();
}

function renderInsights() {
  const t = sums();
  const activeOrders = data.orders.filter(order => ["Yangi", "Jarayonda"].includes(order.status));
  const customers = new Map();
  data.orders.forEach(order => {
    const current = customers.get(order.phone) || { name: order.name, total: 0 };
    current.total += Number(order.total || 0);
    customers.set(order.phone, current);
  });
  const topCustomer = [...customers.values()].sort((a, b) => b.total - a.total)[0];
  $("#topCustomerName").textContent = topCustomer?.name || "—";
  $("#topCustomerValue").textContent = topCustomer ? `${money(topCustomer.total)} jami xarid` : "Hali ma’lumot yo‘q";
  $("#attentionCount").textContent = `${activeOrders.length} buyurtma`;
  $("#attentionText").textContent = activeOrders.length
    ? "Yangi yoki bajarilishni kutayotganlar"
    : "Diqqat talab qiluvchi buyurtma yo‘q";

  if (t.profit < 0) {
    $("#insightTitle").textContent = "Xarajatlarni ko‘rib chiqing";
    $("#insightText").textContent = "Joriy xarajatlar tushumdan oshmoqda. Eng katta xarajatlarni tahlil qiling.";
  } else if (activeOrders.length) {
    $("#insightTitle").textContent = "Faol buyurtmalarni tezroq yakunlang";
    $("#insightText").textContent = `${activeOrders.length} ta buyurtma jarayon yoki yangi holatda. Statuslarni yangilang.`;
  } else if (t.done) {
    $("#insightTitle").textContent = "Yaxshi natija — hisobotni saqlang";
    $("#insightText").textContent = `${t.done} ta bajarilgan buyurtma uchun moliyaviy natija ijobiy.`;
  } else {
    $("#insightTitle").textContent = "Birinchi buyurtmani qo‘shing";
    $("#insightText").textContent = "Ma’lumotlar asosida KPI va tahlillar avtomatik yangilanadi.";
  }
  renderNotifications();
  renderSparklines();
  renderSetupProgress();
}

function renderNotifications() {
  const list = $("#notificationList");
  if (!list) return;
  const newCount = data.orders.filter(order => order.status === "Yangi").length;
  const completedCount = data.orders.filter(order => order.status === "Bajarildi").length;
  list.innerHTML = `
    <div class="notification-item unread"><span class="notification-icon blue"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M12 8h4M12 12h4M12 16h4"/></svg></span><div><strong>${newCount} ta yangi buyurtma</strong><p>Diqqat talab qilinayotgan buyurtmalar</p><small>Bugun</small></div></div>
    <div class="notification-item"><span class="notification-icon green"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></span><div><strong>${completedCount} ta buyurtma bajarildi</strong><p>So‘nggi davr natijasi</p><small>Bu hafta</small></div></div>
    <div class="notification-item"><span class="notification-icon orange"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg></span><div><strong>Moliyaviy hisobot tayyor</strong><p>Xarajatlar va tushum yangilandi</p><small>Yangi</small></div></div>`;
}

function sparklineSVG(values, colorClass) {
  const width = 72;
  const height = 24;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const points = values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : index * width / (values.length - 1);
    const y = height - 3 - ((value - min) / range) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return `<polyline points="${points}" class="${colorClass}" fill="none" vector-effect="non-scaling-stroke"/><circle cx="${points.split(" ").at(-1).split(",")[0]}" cy="${points.split(" ").at(-1).split(",")[1]}" r="2" class="${colorClass}-dot"/>`;
}

function renderSparklines() {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    days.push(toLocalISO(date));
  }
  const revenue = days.map(day => data.orders
    .filter(order => order.status === "Bajarildi" && order.date === day)
    .reduce((sum, order) => sum + Number(order.total || 0), 0));
  const orders = days.map(day => data.orders.filter(order => order.date === day).length);
  const expenses = days.map(day => data.expenses
    .filter(expense => expense.date === day)
    .reduce((sum, expense) => sum + Number(expense.amount || 0), 0));
  const profit = days.map((day, index) => revenue[index] - expenses[index]);

  $("#revenueSparkline").innerHTML = sparklineSVG(revenue, "sparkline-green");
  $("#ordersSparkline").innerHTML = sparklineSVG(orders, "sparkline-blue");
  $("#expensesSparkline").innerHTML = sparklineSVG(expenses, "sparkline-orange");
  $("#profitSparkline").innerHTML = sparklineSVG(profit, "sparkline-purple");
}

function renderSetupProgress() {
  let completed = 1;
  if (data.orders.length) completed++;
  if (data.expenses.length) completed++;
  try {
    if (localStorage.getItem("hisobchi_report_exported") === "true") completed++;
  } catch {}
  const percent = Math.round(completed / 4 * 100);
  $("#setupProgressText").textContent = `${completed}/4 bajarildi`;
  $("#setupProgressBar").style.width = `${percent}%`;
}

function renderAnalytics() {
  const chart = $("#analyticsChart");
  if (!chart) return;

  const period = $("#analyticsPeriod")?.value || "7";
  const now = new Date();
  let buckets = [];

  if (period === "all") {
    const keys = new Set([
      ...data.orders.filter(order => order.date).map(order => order.date.slice(0, 7)),
      ...data.expenses.filter(expense => expense.date).map(expense => expense.date.slice(0, 7))
    ]);
    buckets = [...keys].sort().map(key => {
      const [year, month] = key.split("-").map(Number);
      return {
        key,
        label: new Date(year, month - 1, 1).toLocaleDateString("uz-UZ", { month: "short", year: "2-digit" }),
        matches: date => date.slice(0, 7) === key
      };
    });
  } else {
    const length = Number(period);
    for (let i = length - 1; i >= 0; i--) {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - i);
      const key = toLocalISO(date);
      buckets.push({
        key,
        label: length === 7
          ? date.toLocaleDateString("uz-UZ", { day: "numeric", month: "short" })
          : date.toLocaleDateString("uz-UZ", { day: "numeric" }),
        matches: value => value === key
      });
    }
  }

  if (!buckets.length) buckets = [{ key: "empty", label: "Ma’lumot yo‘q", matches: () => false }];

  const revenueByPeriod = buckets.map(bucket => data.orders
    .filter(order => order.status === "Bajarildi" && bucket.matches(order.date || ""))
    .reduce((sum, order) => sum + Number(order.total || 0), 0));
  const expenseByPeriod = buckets.map(bucket => data.expenses
    .filter(expense => bucket.matches(expense.date || ""))
    .reduce((sum, expense) => sum + Number(expense.amount || 0), 0));
  const periodRevenue = revenueByPeriod.reduce((sum, value) => sum + value, 0);
  const periodExpenses = expenseByPeriod.reduce((sum, value) => sum + value, 0);
  $("#periodRevenue").textContent = money(periodRevenue);
  $("#periodExpenses").textContent = money(periodExpenses);
  $("#periodProfit").textContent = money(periodRevenue - periodExpenses);
  $("#periodProfit").className = periodRevenue >= periodExpenses ? "positive" : "negative";

  const max = Math.max(...revenueByPeriod, ...expenseByPeriod, 1);
  const top = 18;
  const bottom = 178;
  const chartHeight = bottom - top;
  const groupWidth = Math.min(92, 696 / buckets.length);
  const startX = 52;
  let svg = "";

  for (let i = 0; i <= 4; i++) {
    const y = top + chartHeight * i / 4;
    svg += `<line x1="${startX}" y1="${y}" x2="748" y2="${y}" class="chart-grid"/>`;
    const axisValue = Math.round(max * (4 - i) / 4);
    svg += `<text x="42" y="${y + 3}" text-anchor="end" class="chart-axis-label">${axisValue >= 1000000 ? (axisValue / 1000000).toFixed(1) + "M" : axisValue >= 1000 ? (axisValue / 1000).toFixed(0) + "K" : axisValue}</text>`;
  }

  buckets.forEach((bucket, index) => {
    const center = startX + index * groupWidth + groupWidth / 2;
    const barWidth = period === "30" ? 6 : period === "all" ? 14 : 18;
    const revenueHeight = revenueByPeriod[index] / max * chartHeight;
    const expenseHeight = expenseByPeriod[index] / max * chartHeight;
    svg += `<rect x="${center - barWidth - 2}" y="${bottom - revenueHeight}" width="${barWidth}" height="${revenueHeight}" rx="4" class="chart-revenue"><title>${esc(bucket.label)}: ${esc(money(revenueByPeriod[index]))} tushum</title></rect>`;
    svg += `<rect x="${center + 2}" y="${bottom - expenseHeight}" width="${barWidth}" height="${expenseHeight}" rx="4" class="chart-expense"><title>${esc(bucket.label)}: ${esc(money(expenseByPeriod[index]))} xarajat</title></rect>`;
    if (period !== "30" || index % 5 === 0) {
      svg += `<text x="${center}" y="208" text-anchor="middle" class="chart-label">${esc(bucket.label)}</text>`;
    }
  });

  chart.innerHTML = svg;

  const statuses = ["Yangi", "Jarayonda", "Bajarildi", "Bekor qilindi"];
  const totalOrders = data.orders.length || 1;
  $("#statusAnalytics").innerHTML = statuses.map(status => {
    const count = data.orders.filter(order => order.status === status).length;
    const percent = Math.round(count / totalOrders * 100);
    return `<div class="status-analytic"><div><span class="status ${statusClass(status)}">${esc(status)}</span><strong>${count}</strong></div><div class="status-meter"><i style="width:${percent}%"></i></div></div>`;
  }).join("");
}

function renderOrders() {
  const recent = [...data.orders].reverse().slice(0, 5);
  $("#recentOrders").innerHTML = recent.map(o => `<tr><td><strong>#${o.id}</strong></td><td>${esc(o.name)}</td><td>${money(o.total)}</td><td>${statusHTML(o.status)}</td></tr>`).join("");
  $("#recentEmpty").style.display = recent.length ? "none" : "block";
  const q = ($("#orderSearch")?.value || "").toLowerCase();
  const st = $("#statusFilter")?.value || "";
  const list = [...data.orders].reverse().filter(o =>
    `${o.id} ${o.name} ${o.phone} ${o.product}`.toLowerCase().includes(q) && (!st || o.status === st)
  );
  $("#ordersTable").innerHTML = list.map(o => `<tr><td><strong>#${o.id}</strong></td><td><strong>${esc(o.name)}</strong></td><td>${esc(o.phone)}</td><td>${esc(o.product)} × ${o.quantity}</td><td><strong>${money(o.total)}</strong></td><td>${dateFmt(o.date)}</td><td>${statusHTML(o.status)}</td><td><div class="row-actions"><select class="action-select" data-status="${o.id}"><option value="">Holat</option>${["Yangi","Jarayonda","Bajarildi","Bekor qilindi"].map(s => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}</select><button class="edit-row-btn" type="button" data-edit-order="${o.id}" title="Tahrirlash" aria-label="${esc(o.name)} buyurtmasini tahrirlash">Tahrir</button><button class="delete-row-btn" type="button" data-delete-order="${o.id}" title="Buyurtmani o‘chirish" aria-label="${esc(o.name)} buyurtmasini o‘chirish">×</button></div></td></tr>`).join("");
  $("#ordersEmpty").style.display = list.length ? "none" : "block";
}

function renderCustomers() {
  const map = new Map();
  data.orders.forEach(o => {
    const c = map.get(o.phone) || { name: o.name, phone: o.phone, count: 0, total: 0, last: o.date };
    c.count++;
    c.total += o.total;
    if (o.date > c.last) c.last = o.date;
    map.set(o.phone, c);
  });
  const q = ($("#customerSearch")?.value || "").toLowerCase();
  const list = [...map.values()].filter(c => (c.name + " " + c.phone).toLowerCase().includes(q));
  $("#customerCount").textContent = map.size + " ta mijoz";
  $("#customersTable").innerHTML = list.map(c => {
    const initials = c.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
    return `<tr class="customer-row" data-customer-phone="${esc(c.phone)}"><td><div class="customer-cell"><span class="customer-avatar">${esc(initials)}</span><strong>${esc(c.name)}</strong></div></td><td>${esc(c.phone)}</td><td>${c.count}</td><td><strong>${money(c.total)}</strong></td><td>${dateFmt(c.last)}</td></tr>`;
  }).join("");
  $("#customersEmpty").style.display = list.length ? "none" : "block";
}

function renderExpenses() {
  $("#expensesTable").innerHTML = [...data.expenses].reverse().map(e => `<tr><td><strong>${esc(e.title)}</strong></td><td>${money(e.amount)}</td><td>${dateFmt(e.date)}</td><td><div class="row-actions"><button class="edit-row-btn" type="button" data-edit-expense="${e.id}">Tahrir</button><button class="link-btn" type="button" data-delete-expense="${e.id}">O‘chirish</button></div></td></tr>`).join("");
  $("#expensesEmpty").style.display = data.expenses.length ? "none" : "block";
}

let modalTrigger = null;
let editingOrderId = null;
let editingExpenseId = null;
function openModal(id) {
  modalTrigger = document.activeElement;
  $("#" + id).classList.add("show");
  const firstInput = $("#" + id).querySelector("input");
  if (firstInput) requestAnimationFrame(() => firstInput.focus());
  else requestAnimationFrame(() => $("#" + id).querySelector("button.close")?.focus());
}
function closeModal(id) {
  $("#" + id).classList.remove("show");
  if (modalTrigger && typeof modalTrigger.focus === "function") modalTrigger.focus();
  modalTrigger = null;
  if (id === "orderModal") {
    editingOrderId = null;
    $("#orderModalTitle").textContent = "Buyurtma qo‘shish";
  }
  if (id === "expenseModal") {
    editingExpenseId = null;
    $("#expenseModalTitle").textContent = "Xarajat qo‘shish";
  }
}
function openEditOrder(id) {
  const order = data.orders.find(item => item.id === Number(id));
  if (!order) return;
  editingOrderId = order.id;
  const form = $("#orderForm");
  form.elements.name.value = order.name;
  form.elements.phone.value = order.phone;
  form.elements.product.value = order.product;
  form.elements.quantity.value = order.quantity;
  form.elements.price.value = order.price;
  form.elements.note.value = order.note || "";
  $("#liveTotal").textContent = money(order.total);
  $("#orderModalTitle").textContent = "Buyurtmani tahrirlash";
  openModal("orderModal");
}
function openEditExpense(id) {
  const expense = data.expenses.find(item => item.id === Number(id));
  if (!expense) return;
  editingExpenseId = expense.id;
  const form = $("#expenseForm");
  form.elements.title.value = expense.title;
  form.elements.amount.value = expense.amount;
  form.elements.date.value = expense.date;
  $("#expenseModalTitle").textContent = "Xarajatni tahrirlash";
  openModal("expenseModal");
}
function navigate(page) {
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === page));
  document.querySelectorAll(".nav").forEach(n => {
    const active = n.dataset.page === page;
    n.classList.toggle("active", active);
    if (active) n.setAttribute("aria-current", "page");
    else n.removeAttribute("aria-current");
  });
  const titles = { dashboard: "Umumiy ko‘rinish", orders: "Buyurtmalar", customers: "Mijozlar", expenses: "Xarajatlar", reports: "Hisobotlar", faq: "FAQ", contact: "Aloqa" };
  $("#crumbTitle").textContent = titles[page];
  $("#pageTitle").innerHTML = page === "dashboard" ? 'Xush kelibsiz! <svg class="wave-icon" viewBox="0 0 24 24" aria-label="Salom"><path d="M8 11V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 5-3 8-8 8-3 0-5-1-7-4l-3-4a1.5 1.5 0 0 1 2-2l3 3"/></svg>' : titles[page];
}

document.querySelectorAll(".nav").forEach(b => {
  b.type = "button";
  if (b.classList.contains("active")) b.setAttribute("aria-current", "page");
  b.addEventListener("click", () => {
    if (b.dataset.page) navigate(b.dataset.page);
  });
});
document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => navigate(b.dataset.goto)));
$("#quickAdd").onclick = $("#addOrderBtn").onclick = () => openModal("orderModal");
$("#addExpenseBtn").onclick = () => { $("#expenseForm").date.value = todayISO(); openModal("expenseModal"); };
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(b.dataset.close)));
document.querySelectorAll(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m) closeModal(m.id); }));
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  document.querySelectorAll(".modal.show").forEach(modal => closeModal(modal.id));
});

$("#orderForm").addEventListener("input", () => {
  const f = $("#orderForm");
  $("#liveTotal").textContent = money((Number(f.quantity.value) || 0) * (Number(f.price.value) || 0));
});
$("#orderForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const fd = new FormData(f);
  if (!String(fd.get("name") || "").trim() || !String(fd.get("phone") || "").trim() ||
      !String(fd.get("product") || "").trim()) {
    toast("Majburiy maydonlarni to‘ldiring.");
    return;
  }
  const submitButton = f.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const isEditing = Boolean(editingOrderId);
    const body = JSON.stringify({
      name: fd.get("name"), phone: fd.get("phone"), product: fd.get("product"),
      quantity: Number(fd.get("quantity")), price: Number(fd.get("price")),
      note: fd.get("note"), date: editingOrderId ? data.orders.find(order => order.id === editingOrderId)?.date || todayISO() : todayISO()
    });
    if (isEditing) {
      await api(`/api/orders/${editingOrderId}`, { method: "PATCH", body });
    } else {
      await api("/api/orders", { method: "POST", body });
    }
    await loadData();
    f.reset();
    $("#liveTotal").textContent = money(0);
    closeModal("orderModal");
    toast(isEditing ? "Buyurtma yangilandi!" : "Buyurtma saqlandi!");
  } catch (error) { toast(error.message); }
  finally { submitButton.disabled = false; }
});

$("#expenseForm").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const fd = new FormData(form);
  if (!String(fd.get("title") || "").trim() || !Number(fd.get("amount")) ) {
    toast("Xarajat nomi va summasini tekshiring.");
    return;
  }
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const isEditing = Boolean(editingExpenseId);
    const body = JSON.stringify({
      title: fd.get("title"), amount: Number(fd.get("amount")), date: fd.get("date") || todayISO()
    });
    if (isEditing) {
      await api(`/api/expenses/${editingExpenseId}`, { method: "PATCH", body });
    } else {
      await api("/api/expenses", { method: "POST", body });
    }
    await loadData();
    form.reset();
    closeModal("expenseModal");
    toast(isEditing ? "Xarajat yangilandi!" : "Xarajat saqlandi!");
  } catch (error) { toast(error.message); }
  finally { submitButton.disabled = false; }
});

$("#ordersTable").addEventListener("change", async e => {
  const id = Number(e.target.dataset.status);
  if (!id || !e.target.value) return;
  try {
    await api(`/api/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: e.target.value }) });
    await loadData();
    toast("Buyurtma holati yangilandi.");
  } catch (error) { toast(error.message); }
});

$("#ordersTable").addEventListener("click", async e => {
  const editId = Number(e.target.dataset.editOrder);
  if (editId) {
    openEditOrder(editId);
    return;
  }
  const id = Number(e.target.dataset.deleteOrder);
  if (!id || !confirm("Ushbu buyurtmani o‘chirmoqchimisiz?")) return;
  try {
    await api(`/api/orders/${id}`, { method: "DELETE" });
    await loadData();
    toast("Buyurtma o‘chirildi.");
  } catch (error) { toast(error.message); }
});

$("#expensesTable").addEventListener("click", async e => {
  const editId = Number(e.target.dataset.editExpense);
  if (editId) {
    openEditExpense(editId);
    return;
  }
  const id = Number(e.target.dataset.deleteExpense);
  if (!id || !confirm("Ushbu xarajatni o‘chirmoqchimisiz?")) return;
  try {
    await api(`/api/expenses/${id}`, { method: "DELETE" });
    await loadData();
    toast("Xarajat o‘chirildi.");
  } catch (error) { toast(error.message); }
});

$("#orderSearch").addEventListener("input", renderOrders);
$("#statusFilter").addEventListener("change", renderOrders);
$("#customerSearch").addEventListener("input", renderCustomers);

let selectedCustomerPhone = null;
function openCustomerDrawer(phone) {
  const customerOrders = data.orders.filter(order => order.phone === phone);
  if (!customerOrders.length) return;
  const customer = customerOrders[0];
  const total = customerOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const initials = customer.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  selectedCustomerPhone = phone;
  $("#customerDrawerName").textContent = customer.name;
  $("#customerDrawerAvatar").textContent = initials;
  $("#customerDrawerPhone").textContent = customer.phone;
  $("#customerDrawerStatus").textContent = customerOrders.some(order => order.status === "Yangi") ? "Yangi buyurtma mavjud" : "Aktiv mijoz";
  $("#customerDrawerTotal").textContent = money(total);
  $("#customerDrawerCount").textContent = customerOrders.length;
  $("#customerDrawerOrders").innerHTML = [...customerOrders].reverse().slice(0, 5).map(order =>
    `<div class="customer-order-item"><div><strong>${esc(order.product)}</strong><small>${dateFmt(order.date)}</small></div><div><strong>${money(order.total)}</strong>${statusHTML(order.status)}</div></div>`
  ).join("");
  $("#customerDrawer").classList.add("show");
  $("#customerDrawer").setAttribute("aria-hidden", "false");
}
function closeCustomerDrawer() {
  $("#customerDrawer").classList.remove("show");
  $("#customerDrawer").setAttribute("aria-hidden", "true");
  selectedCustomerPhone = null;
}

$("#customersTable").addEventListener("click", event => {
  const row = event.target.closest("[data-customer-phone]");
  if (row) openCustomerDrawer(row.dataset.customerPhone);
});
$("#customerDrawerClose").addEventListener("click", closeCustomerDrawer);
$("#customerDrawerAdd").addEventListener("click", () => {
  if (!selectedCustomerPhone) return;
  const customer = data.orders.find(order => order.phone === selectedCustomerPhone);
  closeCustomerDrawer();
  openModal("orderModal");
  if (customer) {
    const form = $("#orderForm");
    form.elements.name.value = customer.name;
    form.elements.phone.value = customer.phone;
  }
});

document.querySelectorAll("[data-action]").forEach(button => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;
    if (action === "order") openModal("orderModal");
    if (action === "expense") {
      $("#expenseForm").date.value = todayISO();
      openModal("expenseModal");
    }
    if (action === "customers" || action === "reports") navigate(action);
  });
});
$("#analyticsPeriod").addEventListener("change", () => {
  const periodText = { "7": "Oxirgi 7 kun", "30": "Oxirgi 30 kun", all: "Barcha davr" };
  $("#analyticsPeriod").closest(".analytics-panel").querySelector(".panel-head p").textContent =
    `${periodText[$("#analyticsPeriod").value]}lik tushum va xarajatlar`;
  renderAnalytics();
});

$("#exportBtn").addEventListener("click", () => {
  const rows = [["Turi","ID","Nomi/Mijoz","Telefon","Mahsulot","Miqdor","Birlik narxi","Jami","Sana","Holat"]];
  data.orders.forEach(o => rows.push(["Buyurtma",o.id,o.name,o.phone,o.product,o.quantity,o.price,o.total,o.date,o.status]));
  data.expenses.forEach(x => rows.push(["Xarajat",x.id,x.title,"","","","",x.amount,x.date,""]));
  const csv = "\uFEFF" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g,'""')}"`).join(";")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "hisobot.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 100);
  try { localStorage.setItem("hisobchi_report_exported", "true"); } catch {}
  renderSetupProgress();
  toast("Hisobot yuklab olindi.");
});

$("#today").textContent = new Date().toLocaleDateString("uz-UZ", { day:"numeric", month:"long", year:"numeric" });

$("#contactForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const fd = new FormData(form);
  const name = String(fd.get("name") || "").trim();
  const message = String(fd.get("message") || "").trim();
  if (!name || !message) {
    toast("Ism va xabar maydonlarini to‘ldiring.");
    return;
  }
  const subject = encodeURIComponent(`Hisobchi xabari: ${name}`);
  const body = encodeURIComponent(`${message}\n\nYuboruvchi: ${name}`);
  window.location.href = `mailto:support@hisobchi.uz?subject=${subject}&body=${body}`;
  form.reset();
});


function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark";
  document.querySelectorAll("#themeToggleSidebar, #themeToggleMobile").forEach(toggle => {
    toggle.setAttribute("aria-label", dark ? "Kunduzgi mavzuni yoqish" : "Tungi mavzuni yoqish");
    toggle.title = dark ? "Kunduzgi mavzu" : "Tungi mavzu";
  });
  document.querySelector('meta[name="theme-color"]').setAttribute("content", dark ? "#0f172a" : "#1e293b");
}

let savedTheme = null;
try {
  savedTheme = localStorage.getItem("hisobchi_theme");
} catch {}
applyTheme(savedTheme || document.documentElement.dataset.theme || "light");

function toggleTheme() {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("hisobchi_theme", nextTheme);
  } catch {}
  applyTheme(nextTheme);
  toast(nextTheme === "dark" ? "Tungi mavzu yoqildi" : "Kunduzgi mavzu yoqildi");
}
$("#themeToggleSidebar").addEventListener("click", toggleTheme);
$("#themeToggleMobile").addEventListener("click", toggleTheme);

$("#mobileQuickAdd").addEventListener("click", () => openModal("orderModal"));

$("#notificationBtn").addEventListener("click", () => {
  const popover = $("#notificationPopover");
  const open = popover.classList.toggle("show");
  $("#notificationBtn").setAttribute("aria-expanded", open ? "true" : "false");
});
document.addEventListener("click", event => {
  if (event.target.closest("#notificationBtn") || event.target.closest("#notificationPopover")) return;
  $("#notificationPopover")?.classList.remove("show");
  $("#notificationBtn")?.setAttribute("aria-expanded", "false");
});
$("#markReadBtn").addEventListener("click", () => {
  document.querySelectorAll(".notification-item.unread").forEach(item => item.classList.remove("unread"));
  document.querySelector(".notification-dot")?.classList.add("read");
  toast("Barcha bildirishnomalar o‘qildi.");
});
$("#onboardingClose").addEventListener("click", () => {
  $("#onboardingCard").classList.add("dismissed");
  try {
    localStorage.setItem("hisobchi_onboarding_dismissed", "true");
  } catch {}
});

try {
  if (localStorage.getItem("hisobchi_onboarding_dismissed") === "true") {
    $("#onboardingCard").classList.add("dismissed");
  }
} catch {}

const sessionKey = "hisobchi_session";

function showApp() {
  $("#loginScreen").classList.add("logged-in");
  $("#appShell").classList.add("active");
  document.body.classList.add("authenticated");
  seedDemoData();
  loadData();
}

function initAuth() {
  try {
    const session = localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey);
    if (session) showApp();
  } catch {
    document.body.classList.remove("authenticated");
  }
}

$("#loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const fd = new FormData(form);
  const login = fd.get("email").trim();
  const password = fd.get("password");
  const error = $("#loginError");
  error.textContent = "";
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify({ login, password }) });
    const session = JSON.stringify({ login, name: "Administrator" });
    if (form.elements.remember.checked) localStorage.setItem(sessionKey, session);
    else sessionStorage.setItem(sessionKey, session);
    showApp();
  } catch (err) {
    error.textContent = err.message;
  }
});

$("#togglePassword").addEventListener("click", () => {
  const input = $("#loginPassword");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  $("#togglePassword").textContent = show ? "Yashirish" : "Ko‘rsatish";
});

$("#demoFill").addEventListener("click", () => {
  $("#loginEmail").value = "admin";
  $("#loginPassword").value = "admin123";
  $("#loginPassword").focus();
});

$("#logoutBtn").addEventListener("click", () => {
  try {
    localStorage.removeItem(sessionKey);
    sessionStorage.removeItem(sessionKey);
  } catch {}
  document.body.classList.remove("authenticated");
  $("#appShell").classList.remove("active");
  $("#loginScreen").classList.remove("logged-in");
  $("#loginForm").reset();
  $("#loginEmail").focus();
});

initAuth();
