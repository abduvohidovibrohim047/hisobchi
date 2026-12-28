let data = { orders: [], expenses: [] };
const $ = selector => document.querySelector(selector);
const money = n => new Intl.NumberFormat("uz-UZ").format(Math.round(Number(n) || 0)) + " so‘m";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const todayISO = () => new Date().toISOString().slice(0, 10);

async function api(path, options = {}) {
  if (window.location.hostname.endsWith("github.io")) {
    const storageKey = "hisobchi_github_pages_v1";
    const getLocalData = () => JSON.parse(localStorage.getItem(storageKey) || '{"orders":[],"expenses":[]}');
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
      order.status = body.status;
      setLocalData(localData);
      return order;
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
  renderOrders();
  renderCustomers();
  renderExpenses();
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
  $("#ordersTable").innerHTML = list.map(o => `<tr><td><strong>#${o.id}</strong></td><td><strong>${esc(o.name)}</strong></td><td>${esc(o.phone)}</td><td>${esc(o.product)} × ${o.quantity}</td><td><strong>${money(o.total)}</strong></td><td>${dateFmt(o.date)}</td><td>${statusHTML(o.status)}</td><td><select class="action-select" data-status="${o.id}"><option value="">Holat</option>${["Yangi","Jarayonda","Bajarildi","Bekor qilindi"].map(s => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("");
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
  $("#customersTable").innerHTML = list.map(c => `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.phone)}</td><td>${c.count}</td><td><strong>${money(c.total)}</strong></td><td>${dateFmt(c.last)}</td></tr>`).join("");
  $("#customersEmpty").style.display = list.length ? "none" : "block";
}

function renderExpenses() {
  $("#expensesTable").innerHTML = [...data.expenses].reverse().map(e => `<tr><td><strong>${esc(e.title)}</strong></td><td>${money(e.amount)}</td><td>${dateFmt(e.date)}</td><td><button class="link-btn" data-delete-expense="${e.id}">O‘chirish</button></td></tr>`).join("");
  $("#expensesEmpty").style.display = data.expenses.length ? "none" : "block";
}

function openModal(id) { $("#" + id).classList.add("show"); }
function closeModal(id) { $("#" + id).classList.remove("show"); }
function navigate(page) {
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === page));
  document.querySelectorAll(".nav").forEach(n => n.classList.toggle("active", n.dataset.page === page));
  const titles = { dashboard: "Umumiy ko‘rinish", orders: "Buyurtmalar", customers: "Mijozlar", expenses: "Xarajatlar", reports: "Hisobotlar" };
  $("#crumbTitle").textContent = titles[page];
  $("#pageTitle").innerHTML = page === "dashboard" ? 'Xush kelibsiz! <svg class="wave-icon" viewBox="0 0 24 24" aria-label="Salom"><path d="M8 11V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 5-3 8-8 8-3 0-5-1-7-4l-3-4a1.5 1.5 0 0 1 2-2l3 3"/></svg>' : titles[page];
}

document.querySelectorAll(".nav").forEach(b => b.addEventListener("click", () => navigate(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => navigate(b.dataset.goto)));
$("#quickAdd").onclick = $("#addOrderBtn").onclick = () => openModal("orderModal");
$("#addExpenseBtn").onclick = () => { $("#expenseForm").date.value = todayISO(); openModal("expenseModal"); };
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(b.dataset.close)));
document.querySelectorAll(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m) closeModal(m.id); }));

$("#orderForm").addEventListener("input", () => {
  const f = $("#orderForm");
  $("#liveTotal").textContent = money((Number(f.quantity.value) || 0) * (Number(f.price.value) || 0));
});
$("#orderForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const fd = new FormData(f);
  try {
    await api("/api/orders", { method: "POST", body: JSON.stringify({
      name: fd.get("name"), phone: fd.get("phone"), product: fd.get("product"),
      quantity: Number(fd.get("quantity")), price: Number(fd.get("price")),
      note: fd.get("note"), date: todayISO()
    }) });
    await loadData();
    f.reset();
    $("#liveTotal").textContent = money(0);
    closeModal("orderModal");
    toast("Buyurtma saqlandi!");
  } catch (error) { toast(error.message); }
});

$("#expenseForm").addEventListener("submit", async e => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  try {
    await api("/api/expenses", { method: "POST", body: JSON.stringify({
      title: fd.get("title"), amount: Number(fd.get("amount")), date: fd.get("date") || todayISO()
    }) });
    await loadData();
    e.currentTarget.reset();
    closeModal("expenseModal");
    toast("Xarajat saqlandi!");
  } catch (error) { toast(error.message); }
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

$("#expensesTable").addEventListener("click", async e => {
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
  URL.revokeObjectURL(url);
  toast("Hisobot yuklab olindi.");
});

$("#today").textContent = new Date().toLocaleDateString("uz-UZ", { day:"numeric", month:"long", year:"numeric" });

const sessionKey = "hisobchi_session";

function showApp() {
  $("#loginScreen").classList.add("logged-in");
  $("#appShell").classList.add("active");
  document.body.classList.add("authenticated");
  loadData();
}

function initAuth() {
  const session = localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey);
  if (session) showApp();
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

initAuth();
