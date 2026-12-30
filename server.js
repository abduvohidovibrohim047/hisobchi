const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const port = Number(process.env.PORT) || 3000;
const dataFile = path.join(__dirname, "data.json");

app.use(express.json({ limit: "1mb" }));

function readData() {
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify({ orders: [], expenses: [] }, null, 2));
  }
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    return {
      orders: Array.isArray(data.orders) ? data.orders : [],
      expenses: Array.isArray(data.expenses) ? data.expenses : []
    };
  } catch {
    if (fs.existsSync(dataFile + ".bak")) {
      try {
        const backup = JSON.parse(fs.readFileSync(dataFile + ".bak", "utf8"));
        return {
          orders: Array.isArray(backup.orders) ? backup.orders : [],
          expenses: Array.isArray(backup.expenses) ? backup.expenses : []
        };
      } catch {}
    }
    return { orders: [], expenses: [] };
  }
}

function writeData(data) {
  if (fs.existsSync(dataFile)) {
    fs.copyFileSync(dataFile, dataFile + ".bak");
  }
  const tempFile = dataFile + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
  if (fs.existsSync(dataFile)) {
    fs.unlinkSync(dataFile);
  }
  fs.renameSync(tempFile, dataFile);
}

app.get("/api/state", (_req, res) => {
  res.json(readData());
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "hisobchi", timestamp: new Date().toISOString() });
});

function localISODate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

app.post("/api/login", (req, res) => {
  const login = process.env.APP_LOGIN || "admin";
  const password = process.env.APP_PASSWORD || "admin123";
  if (String(req.body.login || "") === login && String(req.body.password || "") === password) {
    return res.json({ ok: true, name: "Administrator" });
  }
  return res.status(401).json({ error: "Login yoki parol noto'g'ri." });
});

app.post("/api/orders", (req, res) => {
  const { name, phone, product, quantity, price, note = "", date, status = "Yangi" } = req.body;
  const allowedStatuses = ["Yangi", "Jarayonda", "Bajarildi", "Bekor qilindi"];
  const cleanName = String(name || "").trim();
  const cleanPhone = String(phone || "").trim();
  const cleanProduct = String(product || "").trim();
  const quantityNumber = Number(quantity);
  const priceNumber = Number(price);
  if (!cleanName || !cleanPhone || !cleanProduct ||
      !Number.isFinite(quantityNumber) || quantityNumber <= 0 ||
      !Number.isFinite(priceNumber) || priceNumber < 0 ||
      !allowedStatuses.includes(status)) {
    return res.status(400).json({ error: "Buyurtma maydonlarini tekshiring." });
  }
  const data = readData();
  const order = {
    id: Date.now(),
    name: cleanName,
    phone: cleanPhone,
    product: cleanProduct,
    quantity: quantityNumber,
    price: priceNumber,
    total: Math.round(quantityNumber * priceNumber),
    note: String(note).trim(),
    date: date || localISODate(),
    status
  };
  data.orders.push(order);
  writeData(data);
  res.status(201).json(order);
});

app.patch("/api/orders/:id/status", (req, res) => {
  const allowed = ["Yangi", "Jarayonda", "Bajarildi", "Bekor qilindi"];
  if (!allowed.includes(req.body.status)) {
    return res.status(400).json({ error: "Noto'g'ri holat." });
  }
  const data = readData();
  const order = data.orders.find(item => item.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Buyurtma topilmadi." });
  order.status = req.body.status;
  writeData(data);
  res.json(order);
});

app.patch("/api/orders/:id", (req, res) => {
  const data = readData();
  const order = data.orders.find(item => item.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Buyurtma topilmadi." });

  const name = String(req.body.name ?? order.name).trim();
  const phone = String(req.body.phone ?? order.phone).trim();
  const product = String(req.body.product ?? order.product).trim();
  const quantity = Number(req.body.quantity ?? order.quantity);
  const price = Number(req.body.price ?? order.price);
  if (!name || !phone || !product || !Number.isFinite(quantity) || quantity <= 0 ||
      !Number.isFinite(price) || price < 0) {
    return res.status(400).json({ error: "Buyurtma maydonlarini tekshiring." });
  }

  Object.assign(order, {
    name,
    phone,
    product,
    quantity,
    price,
    total: Math.round(quantity * price),
    note: String(req.body.note ?? order.note ?? "").trim(),
    date: String(req.body.date || order.date)
  });
  writeData(data);
  res.json(order);
});

app.delete("/api/orders/:id", (req, res) => {
  const data = readData();
  const before = data.orders.length;
  data.orders = data.orders.filter(item => item.id !== Number(req.params.id));
  if (data.orders.length === before) return res.status(404).json({ error: "Buyurtma topilmadi." });
  writeData(data);
  res.status(204).end();
});

app.post("/api/expenses", (req, res) => {
  const { title, amount, date } = req.body;
  const cleanTitle = String(title || "").trim();
  const amountNumber = Number(amount);
  if (!cleanTitle || !Number.isFinite(amountNumber) || amountNumber <= 0) {
    return res.status(400).json({ error: "Xarajat maydonlarini tekshiring." });
  }
  const data = readData();
  const expense = {
    id: Date.now(),
    title: cleanTitle,
    amount: amountNumber,
    date: date || localISODate()
  };
  data.expenses.push(expense);
  writeData(data);
  res.status(201).json(expense);
});

app.patch("/api/expenses/:id", (req, res) => {
  const data = readData();
  const expense = data.expenses.find(item => item.id === Number(req.params.id));
  if (!expense) return res.status(404).json({ error: "Xarajat topilmadi." });
  const title = String(req.body.title ?? expense.title).trim();
  const amount = Number(req.body.amount ?? expense.amount);
  if (!title || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Xarajat maydonlarini tekshiring." });
  }
  Object.assign(expense, {
    title,
    amount,
    date: String(req.body.date || expense.date)
  });
  writeData(data);
  res.json(expense);
});

app.delete("/api/expenses/:id", (req, res) => {
  const data = readData();
  const before = data.expenses.length;
  data.expenses = data.expenses.filter(item => item.id !== Number(req.params.id));
  if (data.expenses.length === before) return res.status(404).json({ error: "Xarajat topilmadi." });
  writeData(data);
  res.status(204).end();
});

app.use(express.static(__dirname, {
  extensions: ["html"],
  index: "index.html"
}));

app.listen(port, () => {
  console.log(`Hisobchi: http://localhost:${port}`);
});
