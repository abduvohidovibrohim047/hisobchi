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
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

function writeData(data) {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

app.get("/api/state", (_req, res) => {
  res.json(readData());
});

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
  if (!name || !phone || !product || Number(quantity) <= 0 || Number(price) < 0) {
    return res.status(400).json({ error: "Buyurtma maydonlarini tekshiring." });
  }
  const data = readData();
  const order = {
    id: Date.now(),
    name: String(name).trim(),
    phone: String(phone).trim(),
    product: String(product).trim(),
    quantity: Number(quantity),
    price: Number(price),
    total: Math.round(Number(quantity) * Number(price)),
    note: String(note).trim(),
    date: date || new Date().toISOString().slice(0, 10),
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

app.post("/api/expenses", (req, res) => {
  const { title, amount, date } = req.body;
  if (!title || Number(amount) <= 0) {
    return res.status(400).json({ error: "Xarajat maydonlarini tekshiring." });
  }
  const data = readData();
  const expense = {
    id: Date.now(),
    title: String(title).trim(),
    amount: Number(amount),
    date: date || new Date().toISOString().slice(0, 10)
  };
  data.expenses.push(expense);
  writeData(data);
  res.status(201).json(expense);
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
