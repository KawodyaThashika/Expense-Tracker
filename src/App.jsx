import { useState, useEffect, useCallback, useRef } from "react";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const DEFAULT_CATEGORIES = [
  { id: "cat_food", name: "Food & Dining", type: "expense", icon: "🍽️", color: "#FF6B6B" },
  { id: "cat_transport", name: "Transport", type: "expense", icon: "🚗", color: "#4ECDC4" },
  { id: "cat_rent", name: "Rent & Housing", type: "expense", icon: "🏠", color: "#45B7D1" },
  { id: "cat_health", name: "Health & Medical", type: "expense", icon: "💊", color: "#96CEB4" },
  { id: "cat_shopping", name: "Shopping", type: "expense", icon: "🛍️", color: "#FFEAA7" },
  { id: "cat_entertainment", name: "Entertainment", type: "expense", icon: "🎬", color: "#DDA0DD" },
  { id: "cat_bills", name: "Bills & Utilities", type: "expense", icon: "⚡", color: "#F0A500" },
  { id: "cat_education", name: "Education", type: "expense", icon: "📚", color: "#74B9FF" },
  { id: "cat_salary", name: "Salary", type: "income", icon: "💼", color: "#00B894" },
  { id: "cat_freelance", name: "Freelance", type: "income", icon: "💻", color: "#00CEC9" },
  { id: "cat_investment", name: "Investment", type: "income", icon: "📈", color: "#6C5CE7" },
  { id: "cat_gift", name: "Gift / Bonus", type: "income", icon: "🎁", color: "#FD79A8" },
];

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ─── STORAGE ──────────────────────────────────────────────────────────────────
const storage = {
  get: async (key) => {
    try { const r = await window.storage.get(key); return r ? JSON.parse(r.value) : null; }
    catch { return null; }
  },
  set: async (key, value) => {
    try { await window.storage.set(key, JSON.stringify(value)); } catch {}
  }
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const fmt = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);
const fmtDate = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const today = () => new Date().toISOString().split("T")[0];
const monthKey = (date) => date.slice(0, 7);
const currentMonth = () => today().slice(0, 7);

function getMonthlyData(transactions, month) {
  return transactions.filter(t => t.date.startsWith(month));
}
function sumType(txns, type) {
  return txns.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0);
}

// ─── COMPONENTS ───────────────────────────────────────────────────────────────

// Mini donut chart
function DonutChart({ data, size = 120 }) {
  if (!data || data.length === 0) return <div style={{ width: size, height: size, borderRadius: "50%", background: "var(--surface2)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)", fontSize: 11 }}>No data</div>;
  const total = data.reduce((a, d) => a + d.value, 0);
  if (total === 0) return null;
  let cumulative = 0;
  const r = 45, cx = 60, cy = 60, stroke = 18;
  const circumference = 2 * Math.PI * r;
  const segments = data.map((d) => {
    const pct = d.value / total;
    const dash = pct * circumference;
    const offset = circumference - cumulative * circumference;
    cumulative += pct;
    return { ...d, dash, offset };
  });
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" style={{ filter: "drop-shadow(0 4px 12px rgba(0,0,0,0.15))" }}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--surface2)" strokeWidth={stroke} />
      {segments.map((s, i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={s.color} strokeWidth={stroke}
          strokeDasharray={`${s.dash} ${circumference - s.dash}`}
          strokeDashoffset={s.offset}
          style={{ transition: "all 0.5s ease", transform: "rotate(-90deg)", transformOrigin: "60px 60px" }} />
      ))}
    </svg>
  );
}

// Bar sparkline
function BarChart({ data }) {
  if (!data || data.length === 0) return null;
  const max = Math.max(...data.map(d => d.expense || 0), 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 80, padding: "0 4px" }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          <div style={{ width: "100%", height: Math.max(4, (d.expense / max) * 60), background: "linear-gradient(180deg, var(--accent), var(--accent2))", borderRadius: "4px 4px 0 0", transition: "height 0.5s ease" }} />
          <span style={{ fontSize: 9, color: "var(--muted)", letterSpacing: 0.5 }}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

// Alert badge
function Alert({ type, message, onClose }) {
  const colors = { warning: "#F0A500", danger: "#FF6B6B", success: "#00B894", info: "#74B9FF" };
  return (
    <div style={{ background: colors[type] + "22", border: `1px solid ${colors[type]}55`, borderLeft: `4px solid ${colors[type]}`, borderRadius: 10, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
      <span style={{ color: "var(--text)", fontSize: 13 }}>
        {type === "danger" ? "🚨" : type === "warning" ? "⚠️" : type === "success" ? "✅" : "ℹ️"} {message}
      </span>
      {onClose && <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--muted)", cursor: "pointer", fontSize: 16 }}>×</button>}
    </div>
  );
}

// Modal
function Modal({ title, onClose, children }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: 28, width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 24px 64px rgba(0,0,0,0.4)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 18, color: "var(--text)", fontFamily: "'DM Serif Display', Georgia, serif" }}>{title}</h3>
          <button onClick={onClose} style={{ background: "var(--surface2)", border: "none", borderRadius: 8, width: 32, height: 32, cursor: "pointer", color: "var(--text)", fontSize: 18 }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Input field
function Field({ label, type = "text", value, onChange, options, placeholder, min, step, required }) {
  const style = { width: "100%", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "10px 14px", color: "var(--text)", fontSize: 14, boxSizing: "border-box", outline: "none", fontFamily: "inherit" };
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 6, letterSpacing: 0.5, textTransform: "uppercase" }}>{label}</label>
      {type === "select" ? (
        <select style={style} value={value} onChange={e => onChange(e.target.value)}>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : type === "textarea" ? (
        <textarea style={{ ...style, resize: "vertical", minHeight: 72 }} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
      ) : (
        <input style={style} type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} min={min} step={step} required={required} />
      )}
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function ExpenseTracker() {
  // ── Auth state
  const [authView, setAuthView] = useState("login"); // login | register
  const [currentUser, setCurrentUser] = useState(null);
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");

  // ── App state
  const [page, setPage] = useState("dashboard");
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [budgets, setBudgets] = useState([]);
  const [darkMode, setDarkMode] = useState(true);
  const [loaded, setLoaded] = useState(false);

  // ── Modal state
  const [txnModal, setTxnModal] = useState(null); // null | { mode, data }
  const [catModal, setCatModal] = useState(null);
  const [budgetModal, setBudgetModal] = useState(null);

  // ── Filter state
  const [filterMonth, setFilterMonth] = useState(currentMonth());
  const [filterType, setFilterType] = useState("all");
  const [filterCat, setFilterCat] = useState("all");
  const [searchQ, setSearchQ] = useState("");

  // ── AI state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTips, setAiTips] = useState([]);

  // ── Alerts
  const [alerts, setAlerts] = useState([]);

  // ─── Load from storage
  useEffect(() => {
    (async () => {
      const user = await storage.get("current_user");
      if (user) {
        setCurrentUser(user);
        await loadUserData(user.id);
      }
      const dm = await storage.get("dark_mode");
      if (dm !== null) setDarkMode(dm);
      setLoaded(true);
    })();
  }, []);

  async function loadUserData(userId) {
    const txns = await storage.get(`txns_${userId}`) || [];
    const cats = await storage.get(`cats_${userId}`) || DEFAULT_CATEGORIES;
    const bdgs = await storage.get(`budgets_${userId}`) || [];
    setTransactions(txns);
    setCategories(cats);
    setBudgets(bdgs);
  }

  async function saveTransactions(txns) {
    setTransactions(txns);
    await storage.set(`txns_${currentUser.id}`, txns);
    checkBudgetAlerts(txns, budgets);
  }
  async function saveCategories(cats) {
    setCategories(cats);
    await storage.set(`cats_${currentUser.id}`, cats);
  }
  async function saveBudgets(bdgs) {
    setBudgets(bdgs);
    await storage.set(`budgets_${currentUser.id}`, bdgs);
    checkBudgetAlerts(transactions, bdgs);
  }

  // ─── Budget alerts
  function checkBudgetAlerts(txns, bdgs) {
    const newAlerts = [];
    const month = currentMonth();
    const monthTxns = getMonthlyData(txns, month);
    bdgs.forEach(b => {
      let spent = 0;
      if (b.category_id) {
        spent = monthTxns.filter(t => t.type === "expense" && t.category_id === b.category_id).reduce((a, t) => a + t.amount, 0);
      } else {
        spent = sumType(monthTxns, "expense");
      }
      const pct = b.amount > 0 ? (spent / b.amount) * 100 : 0;
      const cat = categories.find(c => c.id === b.category_id);
      const label = cat ? cat.name : "Total";
      if (pct >= 100) newAlerts.push({ type: "danger", message: `🚨 ${label} budget exceeded! Spent ${fmt(spent)} of ${fmt(b.amount)}` });
      else if (pct >= 80) newAlerts.push({ type: "warning", message: `⚠️ ${label} budget at ${Math.round(pct)}%. Spent ${fmt(spent)} of ${fmt(b.amount)}` });
    });
    setAlerts(newAlerts);
  }

  // ─── Auth
  async function handleRegister() {
    setAuthError("");
    if (!authForm.name || !authForm.email || !authForm.password) return setAuthError("All fields required.");
    const users = await storage.get("users") || [];
    if (users.find(u => u.email === authForm.email)) return setAuthError("Email already registered.");
    const user = { id: uid(), name: authForm.name, email: authForm.email, password: authForm.password, created: today() };
    await storage.set("users", [...users, user]);
    await storage.set("current_user", user);
    setCurrentUser(user);
    setLoaded(true);
  }

  async function handleLogin() {
    setAuthError("");
    const users = await storage.get("users") || [];
    const user = users.find(u => u.email === authForm.email && u.password === authForm.password);
    if (!user) return setAuthError("Invalid email or password.");
    await storage.set("current_user", user);
    setCurrentUser(user);
    await loadUserData(user.id);
  }

  async function handleLogout() {
    await storage.set("current_user", null);
    setCurrentUser(null);
    setTransactions([]); setCategories(DEFAULT_CATEGORIES); setBudgets([]);
    setPage("dashboard"); setAlerts([]);
  }

  // ─── Transaction CRUD
  function openAddTxn(type) { setTxnModal({ mode: "add", data: { type, amount: "", category_id: categories.filter(c => c.type === type)[0]?.id || "", date: today(), description: "", notes: "" } }); }
  function openEditTxn(txn) { setTxnModal({ mode: "edit", data: { ...txn } }); }

  async function saveTxn() {
    const d = txnModal.data;
    if (!d.amount || !d.category_id || !d.date) return;
    const txn = { ...d, amount: parseFloat(d.amount), id: d.id || uid() };
    let updated;
    if (txnModal.mode === "add") updated = [txn, ...transactions];
    else updated = transactions.map(t => t.id === txn.id ? txn : t);
    await saveTransactions(updated);
    setTxnModal(null);
  }

  async function deleteTxn(id) {
    await saveTransactions(transactions.filter(t => t.id !== id));
  }

  // ─── Category CRUD
  async function saveCat() {
    const d = catModal.data;
    if (!d.name || !d.type) return;
    const cat = { ...d, id: d.id || `cat_custom_${uid()}` };
    let updated;
    if (catModal.mode === "add") updated = [...categories, cat];
    else updated = categories.map(c => c.id === cat.id ? cat : c);
    await saveCategories(updated);
    setCatModal(null);
  }

  async function deleteCat(id) {
    await saveCategories(categories.filter(c => c.id !== id));
  }

  // ─── Budget CRUD
  async function saveBudget() {
    const d = budgetModal.data;
    if (!d.amount || !d.month) return;
    const budget = { ...d, amount: parseFloat(d.amount), id: d.id || uid() };
    let updated;
    if (budgetModal.mode === "add") updated = [...budgets, budget];
    else updated = budgets.map(b => b.id === budget.id ? budget : b);
    await saveBudgets(updated);
    setBudgetModal(null);
  }

  async function deleteBudget(id) {
    await saveBudgets(budgets.filter(b => b.id !== id));
  }

  // ─── AI Analysis
  async function getAiTips() {
    setAiLoading(true);
    setAiTips([]);
    const month = currentMonth();
    const monthTxns = getMonthlyData(transactions, month);
    const expTotal = sumType(monthTxns, "expense");
    const incTotal = sumType(monthTxns, "income");
    const catBreakdown = categories.filter(c => c.type === "expense").map(c => ({
      name: c.name,
      total: monthTxns.filter(t => t.category_id === c.id).reduce((a, t) => a + t.amount, 0)
    })).filter(c => c.total > 0);

    const prompt = `You are a personal finance advisor. Analyze this month's finances:
Income: $${incTotal.toFixed(2)}, Expenses: $${expTotal.toFixed(2)}, Balance: $${(incTotal - expTotal).toFixed(2)}
Category breakdown: ${catBreakdown.map(c => `${c.name}: $${c.total.toFixed(2)}`).join(", ")}
Give exactly 4 practical, specific saving tips as a JSON array of objects with "icon" (emoji), "tip" (short title), and "detail" (1-2 sentence advice). Return ONLY the JSON array.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1000, messages: [{ role: "user", content: prompt }] })
      });
      const data = await res.json();
      const text = data.content?.map(c => c.text || "").join("") || "[]";
      const clean = text.replace(/```json|```/g, "").trim();
      const tips = JSON.parse(clean);
      setAiTips(tips);
    } catch (e) {
      setAiTips([{ icon: "⚠️", tip: "Analysis unavailable", detail: "Could not connect to AI service. Please try again." }]);
    }
    setAiLoading(false);
  }

  // ─── Derived data
  const monthTxns = getMonthlyData(transactions, filterMonth);
  const totalIncome = sumType(monthTxns, "income");
  const totalExpense = sumType(monthTxns, "expense");
  const balance = totalIncome - totalExpense;

  const allMonthIncome = sumType(transactions, "income");
  const allMonthExpense = sumType(transactions, "expense");

  const filteredTxns = transactions.filter(t => {
    if (filterType !== "all" && t.type !== filterType) return false;
    if (filterCat !== "all" && t.category_id !== filterCat) return false;
    if (!t.date.startsWith(filterMonth)) return false;
    if (searchQ && !t.description?.toLowerCase().includes(searchQ.toLowerCase())) return false;
    return true;
  }).sort((a, b) => new Date(b.date) - new Date(a.date));

  const catExpenseData = categories.filter(c => c.type === "expense").map(c => ({
    name: c.name, icon: c.icon, color: c.color,
    value: monthTxns.filter(t => t.type === "expense" && t.category_id === c.id).reduce((a, t) => a + t.amount, 0)
  })).filter(c => c.value > 0).sort((a, b) => b.value - a.value);

  // Last 6 months bar data
  const last6 = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setMonth(d.getMonth() - (5 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const txns = getMonthlyData(transactions, key);
    return { label: MONTHS[d.getMonth()], expense: sumType(txns, "expense") };
  });

  // CSS variables
  const cssVars = darkMode ? {
    "--bg": "#0A0E1A", "--surface": "#111827", "--surface2": "#1C2537", "--border": "#243046",
    "--text": "#E8EDF7", "--muted": "#6B7A99", "--accent": "#5B8DEF", "--accent2": "#A78BFA",
    "--green": "#10B981", "--red": "#EF4444", "--yellow": "#F59E0B"
  } : {
    "--bg": "#F1F5FB", "--surface": "#FFFFFF", "--surface2": "#F8FAFF", "--border": "#E2E8F4",
    "--text": "#1A2333", "--muted": "#7B8FAD", "--accent": "#4070D8", "--accent2": "#7C3AED",
    "--green": "#059669", "--red": "#DC2626", "--yellow": "#D97706"
  };

  // ─── AUTH SCREEN
  if (!currentUser) {
    return (
      <div style={{ ...cssVars, minHeight: "100vh", background: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans', system-ui, sans-serif", padding: 16 }}>
        <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@300;400;500;600&display=swap" rel="stylesheet" />
        <div style={{ width: "100%", maxWidth: 420 }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <div style={{ fontSize: 48, marginBottom: 8 }}>💰</div>
            <h1 style={{ margin: 0, fontSize: 32, fontFamily: "'DM Serif Display', Georgia, serif", color: "var(--text)" }}>Personal Expense Tracker</h1>
            <p style={{ color: "var(--muted)", margin: "8px 0 0" }}>Personal Finance Tracker</p>
          </div>
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: 32, boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
            <div style={{ display: "flex", gap: 8, marginBottom: 28, background: "var(--surface2)", borderRadius: 12, padding: 4 }}>
              {["login", "register"].map(v => (
                <button key={v} onClick={() => { setAuthView(v); setAuthError(""); }} style={{ flex: 1, padding: "10px", borderRadius: 10, border: "none", background: authView === v ? "var(--accent)" : "transparent", color: authView === v ? "#fff" : "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 500, transition: "all 0.2s" }}>
                  {v === "login" ? "Sign In" : "Register"}
                </button>
              ))}
            </div>
            {authView === "register" && <Field label="Full Name" value={authForm.name} onChange={v => setAuthForm(p => ({ ...p, name: v }))} placeholder="John Doe" />}
            <Field label="Email" type="email" value={authForm.email} onChange={v => setAuthForm(p => ({ ...p, email: v }))} placeholder="you@example.com" />
            <Field label="Password" type="password" value={authForm.password} onChange={v => setAuthForm(p => ({ ...p, password: v }))} placeholder="••••••••" />
            {authError && <div style={{ color: "var(--red)", fontSize: 13, marginBottom: 16, padding: "10px 14px", background: "var(--red)15", borderRadius: 8 }}>{authError}</div>}
            <button onClick={authView === "login" ? handleLogin : handleRegister}
              style={{ width: "100%", padding: "13px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 12, color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              {authView === "login" ? "Sign In" : "Create Account"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── MAIN APP
  const navItems = [
    { id: "dashboard", icon: "⚡", label: "Dashboard" },
    { id: "transactions", icon: "📋", label: "Transactions" },
    { id: "budget", icon: "🎯", label: "Budget" },
    { id: "reports", icon: "📊", label: "Reports" },
    { id: "categories", icon: "🏷️", label: "Categories" },
    { id: "ai", icon: "🤖", label: "AI Advisor" },
  ];

  return (
    <div style={{ ...cssVars, minHeight: "100vh", background: "var(--bg)", fontFamily: "'DM Sans', system-ui, sans-serif", display: "flex", flexDirection: "column" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@300;400;500;600&display=swap" rel="stylesheet" />

      {/* Header */}
      <header style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 64, position: "sticky", top: 0, zIndex: 100, backdropFilter: "blur(12px)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 24 }}>💰</span>
          <span style={{ fontFamily: "'DM Serif Display', serif", fontSize: 22, color: "var(--text)" }}>Personal Expense Tracker</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => { setDarkMode(!darkMode); storage.set("dark_mode", !darkMode); }}
            style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 12px", cursor: "pointer", color: "var(--text)", fontSize: 16 }}>
            {darkMode ? "☀️" : "🌙"}
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: "50%", background: "linear-gradient(135deg, var(--accent), var(--accent2))", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 600, fontSize: 14 }}>
              {currentUser.name[0].toUpperCase()}
            </div>
            <span style={{ color: "var(--muted)", fontSize: 13 }}>{currentUser.name}</span>
          </div>
          <button onClick={handleLogout} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 14px", cursor: "pointer", color: "var(--muted)", fontSize: 13 }}>Logout</button>
        </div>
      </header>

      <div style={{ display: "flex", flex: 1 }}>
        {/* Sidebar */}
        <nav style={{ width: 220, background: "var(--surface)", borderRight: "1px solid var(--border)", padding: "24px 12px", flexShrink: 0, position: "sticky", top: 64, height: "calc(100vh - 64px)", overflowY: "auto" }}>
          {navItems.map(n => (
            <button key={n.id} onClick={() => setPage(n.id)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", borderRadius: 12, border: "none", background: page === n.id ? "linear-gradient(135deg, var(--accent)20, var(--accent2)15)" : "none", color: page === n.id ? "var(--accent)" : "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: page === n.id ? 600 : 400, marginBottom: 4, textAlign: "left", transition: "all 0.2s", borderLeft: page === n.id ? "3px solid var(--accent)" : "3px solid transparent" }}>
              <span>{n.icon}</span> {n.label}
            </button>
          ))}
          {/* Quick add */}
          <div style={{ marginTop: 24, padding: "0 2px" }}>
            <p style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 1, margin: "0 0 8px 12px" }}>Quick Add</p>
            <button onClick={() => openAddTxn("expense")} style={{ width: "100%", padding: "10px", background: "var(--red)20", border: "1px dashed var(--red)55", borderRadius: 10, color: "var(--red)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 500, marginBottom: 6 }}>+ Expense</button>
            <button onClick={() => openAddTxn("income")} style={{ width: "100%", padding: "10px", background: "var(--green)20", border: "1px dashed var(--green)55", borderRadius: 10, color: "var(--green)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 500 }}>+ Income</button>
          </div>
        </nav>

        {/* Content */}
        <main style={{ flex: 1, padding: "28px 28px", overflowX: "hidden" }}>
          {/* Alerts */}
          {alerts.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
              {alerts.map((a, i) => <Alert key={i} {...a} onClose={() => setAlerts(prev => prev.filter((_, j) => j !== i))} />)}
            </div>
          )}

          {/* ── DASHBOARD ── */}
          {page === "dashboard" && (
            <div>
              <h2 style={{ margin: "0 0 24px", fontFamily: "'DM Serif Display', serif", fontSize: 26, color: "var(--text)" }}>
                Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, {currentUser.name.split(" ")[0]} 👋
              </h2>

              {/* Month selector */}
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
                <input type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)}
                  style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "8px 14px", color: "var(--text)", fontFamily: "inherit", fontSize: 14 }} />
                <span style={{ color: "var(--muted)", fontSize: 13 }}>Viewing: {new Date(filterMonth + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
              </div>

              {/* KPI Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginBottom: 24 }}>
                {[
                  { label: "Total Income", value: fmt(totalIncome), icon: "📥", color: "var(--green)", bg: "var(--green)" },
                  { label: "Total Expenses", value: fmt(totalExpense), icon: "📤", color: "var(--red)", bg: "var(--red)" },
                  { label: "Net Balance", value: fmt(balance), icon: balance >= 0 ? "✅" : "⚠️", color: balance >= 0 ? "var(--green)" : "var(--red)", bg: balance >= 0 ? "var(--green)" : "var(--red)" },
                  { label: "Transactions", value: monthTxns.length, icon: "📋", color: "var(--accent)", bg: "var(--accent)" },
                ].map((k, i) => (
                  <div key={i} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: "20px 24px", position: "relative", overflow: "hidden" }}>
                    <div style={{ position: "absolute", top: -10, right: -10, width: 70, height: 70, borderRadius: "50%", background: k.bg + "15" }} />
                    <div style={{ fontSize: 28, marginBottom: 8 }}>{k.icon}</div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: k.color, marginBottom: 4 }}>{k.value}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>{k.label}</div>
                  </div>
                ))}
              </div>

              {/* Charts row */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
                {/* Donut */}
                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24 }}>
                  <h3 style={{ margin: "0 0 20px", fontSize: 15, color: "var(--text)", fontWeight: 600 }}>Expense Breakdown</h3>
                  <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
                    <DonutChart data={catExpenseData} size={130} />
                    <div style={{ flex: 1 }}>
                      {catExpenseData.slice(0, 5).map((c, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div style={{ width: 10, height: 10, borderRadius: 3, background: c.color, flexShrink: 0 }} />
                            <span style={{ fontSize: 12, color: "var(--muted)" }}>{c.icon} {c.name}</span>
                          </div>
                          <span style={{ fontSize: 12, color: "var(--text)", fontWeight: 600 }}>{fmt(c.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bar chart */}
                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24 }}>
                  <h3 style={{ margin: "0 0 20px", fontSize: 15, color: "var(--text)", fontWeight: 600 }}>6-Month Expenses</h3>
                  <BarChart data={last6} />
                </div>
              </div>

              {/* Recent transactions */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <h3 style={{ margin: 0, fontSize: 15, color: "var(--text)", fontWeight: 600 }}>Recent Transactions</h3>
                  <button onClick={() => setPage("transactions")} style={{ background: "none", border: "none", color: "var(--accent)", fontSize: 13, cursor: "pointer" }}>View All →</button>
                </div>
                {transactions.slice(0, 5).map(t => {
                  const cat = categories.find(c => c.id === t.category_id);
                  return (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ width: 40, height: 40, borderRadius: 12, background: (cat?.color || "#888") + "25", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>{cat?.icon || "💸"}</div>
                        <div>
                          <div style={{ fontSize: 14, color: "var(--text)", fontWeight: 500 }}>{t.description || cat?.name}</div>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>{fmtDate(t.date)} · {cat?.name}</div>
                        </div>
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: t.type === "income" ? "var(--green)" : "var(--red)" }}>
                        {t.type === "income" ? "+" : "-"}{fmt(t.amount)}
                      </div>
                    </div>
                  );
                })}
                {transactions.length === 0 && <div style={{ textAlign: "center", color: "var(--muted)", padding: "40px 0" }}>No transactions yet. Add your first one!</div>}
              </div>
            </div>
          )}

          {/* ── TRANSACTIONS ── */}
          {page === "transactions" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <h2 style={{ margin: 0, fontFamily: "'DM Serif Display', serif", fontSize: 26, color: "var(--text)" }}>Transactions</h2>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => openAddTxn("expense")} style={{ padding: "9px 18px", background: "var(--red)20", border: "1px solid var(--red)55", borderRadius: 10, color: "var(--red)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 500 }}>+ Expense</button>
                  <button onClick={() => openAddTxn("income")} style={{ padding: "9px 18px", background: "var(--green)20", border: "1px solid var(--green)55", borderRadius: 10, color: "var(--green)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 500 }}>+ Income</button>
                </div>
              </div>

              {/* Filters */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 16, marginBottom: 20, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <input placeholder="Search transactions..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
                  style={{ flex: 1, minWidth: 160, background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 14px", color: "var(--text)", fontFamily: "inherit", fontSize: 13 }} />
                <input type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)}
                  style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 14px", color: "var(--text)", fontFamily: "inherit", fontSize: 13 }} />
                <select value={filterType} onChange={e => setFilterType(e.target.value)} style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 14px", color: "var(--text)", fontFamily: "inherit", fontSize: 13 }}>
                  <option value="all">All Types</option>
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                </select>
                <select value={filterCat} onChange={e => setFilterCat(e.target.value)} style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 14px", color: "var(--text)", fontFamily: "inherit", fontSize: 13 }}>
                  <option value="all">All Categories</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                </select>
              </div>

              {/* Summary row */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
                {[{ label: "Filtered Income", val: sumType(filteredTxns, "income"), color: "var(--green)" },
                  { label: "Filtered Expenses", val: sumType(filteredTxns, "expense"), color: "var(--red)" },
                  { label: "Net", val: sumType(filteredTxns, "income") - sumType(filteredTxns, "expense"), color: "var(--accent)" }
                ].map((s, i) => (
                  <div key={i} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: "14px 18px" }}>
                    <div style={{ fontSize: 11, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>{s.label}</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: s.color }}>{fmt(s.val)}</div>
                  </div>
                ))}
              </div>

              {/* Transaction list */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, overflow: "hidden" }}>
                {filteredTxns.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--muted)", padding: "60px 0" }}>No transactions found.</div>
                ) : filteredTxns.map(t => {
                  const cat = categories.find(c => c.id === t.category_id);
                  return (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 20px", borderBottom: "1px solid var(--border)", transition: "background 0.15s" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div style={{ width: 44, height: 44, borderRadius: 12, background: (cat?.color || "#888") + "25", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{cat?.icon || "💸"}</div>
                        <div>
                          <div style={{ fontSize: 14, color: "var(--text)", fontWeight: 500 }}>{t.description || cat?.name || "Transaction"}</div>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>{fmtDate(t.date)} · {cat?.name}</div>
                          {t.notes && <div style={{ fontSize: 11, color: "var(--muted)", fontStyle: "italic" }}>{t.notes}</div>}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, color: t.type === "income" ? "var(--green)" : "var(--red)", textAlign: "right" }}>
                          {t.type === "income" ? "+" : "-"}{fmt(t.amount)}
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button onClick={() => openEditTxn(t)} style={{ background: "var(--accent)20", border: "none", borderRadius: 8, width: 30, height: 30, cursor: "pointer", color: "var(--accent)", fontSize: 14 }}>✏️</button>
                          <button onClick={() => deleteTxn(t.id)} style={{ background: "var(--red)20", border: "none", borderRadius: 8, width: 30, height: 30, cursor: "pointer", color: "var(--red)", fontSize: 14 }}>🗑️</button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── BUDGET ── */}
          {page === "budget" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <h2 style={{ margin: 0, fontFamily: "'DM Serif Display', serif", fontSize: 26, color: "var(--text)" }}>Budget Planning</h2>
                <button onClick={() => setBudgetModal({ mode: "add", data: { amount: "", month: currentMonth(), category_id: "" } })}
                  style={{ padding: "9px 18px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 600 }}>
                  + Set Budget
                </button>
              </div>
              {budgets.length === 0 ? (
                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 60, textAlign: "center", color: "var(--muted)" }}>
                  No budgets set yet. Create one to start tracking!
                </div>
              ) : budgets.map(b => {
                const cat = categories.find(c => c.id === b.category_id);
                const month = b.month;
                const monthTxnsB = getMonthlyData(transactions, month);
                let spent = b.category_id
                  ? monthTxnsB.filter(t => t.type === "expense" && t.category_id === b.category_id).reduce((a, t) => a + t.amount, 0)
                  : sumType(monthTxnsB, "expense");
                const pct = Math.min(100, b.amount > 0 ? (spent / b.amount) * 100 : 0);
                const color = pct >= 100 ? "var(--red)" : pct >= 80 ? "var(--yellow)" : "var(--green)";
                return (
                  <div key={b.id} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 20, marginBottom: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 600, color: "var(--text)" }}>
                          {cat ? `${cat.icon} ${cat.name}` : "🌐 Overall Budget"}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>{new Date(b.month + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" })}</div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span style={{ fontSize: 18, fontWeight: 700, color }}>
                          {fmt(spent)} / {fmt(b.amount)}
                        </span>
                        <button onClick={() => setBudgetModal({ mode: "edit", data: { ...b } })} style={{ background: "var(--accent)20", border: "none", borderRadius: 8, width: 28, height: 28, cursor: "pointer", color: "var(--accent)", fontSize: 12 }}>✏️</button>
                        <button onClick={() => deleteBudget(b.id)} style={{ background: "var(--red)20", border: "none", borderRadius: 8, width: 28, height: 28, cursor: "pointer", color: "var(--red)", fontSize: 12 }}>🗑️</button>
                      </div>
                    </div>
                    <div style={{ background: "var(--surface2)", borderRadius: 100, height: 10, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 100, transition: "width 0.5s ease" }} />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>{Math.round(pct)}% used</span>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>Remaining: {fmt(Math.max(0, b.amount - spent))}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── REPORTS ── */}
          {page === "reports" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <h2 style={{ margin: 0, fontFamily: "'DM Serif Display', serif", fontSize: 26, color: "var(--text)" }}>Reports & Analytics</h2>
                <input type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)}
                  style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 14px", color: "var(--text)", fontFamily: "inherit", fontSize: 13 }} />
              </div>

              {/* Monthly summary */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 24 }}>
                {[
                  { label: "Income", val: totalIncome, icon: "📥", color: "var(--green)" },
                  { label: "Expenses", val: totalExpense, icon: "📤", color: "var(--red)" },
                  { label: "Savings Rate", val: totalIncome > 0 ? `${Math.round(((totalIncome - totalExpense) / totalIncome) * 100)}%` : "—", icon: "💰", color: "var(--accent)" }
                ].map((s, i) => (
                  <div key={i} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24, textAlign: "center" }}>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>{s.icon}</div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: s.color }}>{typeof s.val === "number" ? fmt(s.val) : s.val}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Category table */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24, marginBottom: 24 }}>
                <h3 style={{ margin: "0 0 16px", fontSize: 15, color: "var(--text)" }}>Category Breakdown</h3>
                {catExpenseData.length === 0 ? (
                  <div style={{ color: "var(--muted)", fontSize: 13 }}>No expense data for this month.</div>
                ) : catExpenseData.map((c, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                    <span style={{ fontSize: 18, width: 24 }}>{c.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 13, color: "var(--text)" }}>{c.name}</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{fmt(c.value)} ({totalExpense > 0 ? Math.round((c.value / totalExpense) * 100) : 0}%)</span>
                      </div>
                      <div style={{ background: "var(--surface2)", borderRadius: 100, height: 8 }}>
                        <div style={{ width: `${totalExpense > 0 ? (c.value / totalExpense) * 100 : 0}%`, height: "100%", background: c.color, borderRadius: 100 }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* 6-month trend */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24 }}>
                <h3 style={{ margin: "0 0 20px", fontSize: 15, color: "var(--text)" }}>6-Month Spending Trend</h3>
                <div style={{ display: "flex", gap: 12, overflowX: "auto" }}>
                  {last6.map((m, i) => {
                    const txns = getMonthlyData(transactions, (() => { const d = new Date(); d.setMonth(d.getMonth() - (5 - i)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })());
                    const inc = sumType(txns, "income");
                    const exp = sumType(txns, "expense");
                    return (
                      <div key={i} style={{ flex: 1, minWidth: 90, background: "var(--surface2)", borderRadius: 12, padding: "14px 10px", textAlign: "center" }}>
                        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>{m.label}</div>
                        <div style={{ fontSize: 13, color: "var(--green)", fontWeight: 600 }}>{fmt(inc)}</div>
                        <div style={{ fontSize: 13, color: "var(--red)", fontWeight: 600 }}>{fmt(exp)}</div>
                        <div style={{ fontSize: 11, color: inc - exp >= 0 ? "var(--green)" : "var(--red)", marginTop: 4 }}>{fmt(inc - exp)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ── CATEGORIES ── */}
          {page === "categories" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <h2 style={{ margin: 0, fontFamily: "'DM Serif Display', serif", fontSize: 26, color: "var(--text)" }}>Categories</h2>
                <button onClick={() => setCatModal({ mode: "add", data: { name: "", type: "expense", icon: "💡", color: "#5B8DEF" } })}
                  style={{ padding: "9px 18px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 600 }}>
                  + New Category
                </button>
              </div>
              {["expense", "income"].map(type => (
                <div key={type} style={{ marginBottom: 24 }}>
                  <h3 style={{ fontSize: 14, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 1, margin: "0 0 12px" }}>{type === "expense" ? "📤 Expense Categories" : "📥 Income Categories"}</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                    {categories.filter(c => c.type === type).map(c => (
                      <div key={c.id} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 38, height: 38, borderRadius: 10, background: c.color + "25", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{c.icon}</div>
                          <span style={{ fontSize: 14, color: "var(--text)", fontWeight: 500 }}>{c.name}</span>
                        </div>
                        {!c.id.startsWith("cat_") || c.id.includes("custom") ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            <button onClick={() => setCatModal({ mode: "edit", data: { ...c } })} style={{ background: "var(--accent)20", border: "none", borderRadius: 6, width: 26, height: 26, cursor: "pointer", color: "var(--accent)", fontSize: 12 }}>✏️</button>
                            <button onClick={() => deleteCat(c.id)} style={{ background: "var(--red)20", border: "none", borderRadius: 6, width: 26, height: 26, cursor: "pointer", color: "var(--red)", fontSize: 12 }}>🗑️</button>
                          </div>
                        ) : <span style={{ fontSize: 10, color: "var(--muted)", background: "var(--surface2)", padding: "2px 8px", borderRadius: 20 }}>Default</span>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── AI ADVISOR ── */}
          {page === "ai" && (
            <div>
              <h2 style={{ margin: "0 0 8px", fontFamily: "'DM Serif Display', serif", fontSize: 26, color: "var(--text)" }}>🤖 AI Financial Advisor</h2>
              <p style={{ color: "var(--muted)", marginBottom: 28, fontSize: 14 }}>Get personalized insights and saving tips based on your spending patterns.</p>

              {/* Snapshot */}
              <div style={{ background: "linear-gradient(135deg, var(--accent)20, var(--accent2)15)", border: "1px solid var(--accent)40", borderRadius: 16, padding: 24, marginBottom: 24 }}>
                <h3 style={{ margin: "0 0 16px", fontSize: 15, color: "var(--text)" }}>📊 This Month's Snapshot</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
                  {[
                    { l: "Income", v: fmt(sumType(getMonthlyData(transactions, currentMonth()), "income")), c: "var(--green)" },
                    { l: "Expenses", v: fmt(sumType(getMonthlyData(transactions, currentMonth()), "expense")), c: "var(--red)" },
                    { l: "Saved", v: fmt(sumType(getMonthlyData(transactions, currentMonth()), "income") - sumType(getMonthlyData(transactions, currentMonth()), "expense")), c: "var(--accent)" },
                  ].map((s, i) => (
                    <div key={i} style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 20, fontWeight: 700, color: s.c }}>{s.v}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{s.l}</div>
                    </div>
                  ))}
                </div>
              </div>

              <button onClick={getAiTips} disabled={aiLoading}
                style={{ width: "100%", padding: "14px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 12, color: "#fff", fontSize: 15, fontWeight: 600, cursor: aiLoading ? "not-allowed" : "pointer", fontFamily: "inherit", marginBottom: 24, opacity: aiLoading ? 0.8 : 1, transition: "all 0.2s" }}>
                {aiLoading ? "✨ Analyzing your finances..." : "✨ Get AI Saving Tips"}
              </button>

              {aiTips.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
                  {aiTips.map((tip, i) => (
                    <div key={i} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24 }}>
                      <div style={{ fontSize: 36, marginBottom: 12 }}>{tip.icon}</div>
                      <div style={{ fontSize: 16, fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>{tip.tip}</div>
                      <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.6 }}>{tip.detail}</div>
                    </div>
                  ))}
                </div>
              )}

              {!aiLoading && aiTips.length === 0 && (
                <div style={{ textAlign: "center", color: "var(--muted)", padding: "40px 0" }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>🤖</div>
                  <p>Click the button above to get personalized financial advice!</p>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ── TRANSACTION MODAL ── */}
      {txnModal && (
        <Modal title={`${txnModal.mode === "add" ? "Add" : "Edit"} ${txnModal.data.type === "income" ? "Income" : "Expense"}`} onClose={() => setTxnModal(null)}>
          <Field label="Amount ($)" type="number" value={txnModal.data.amount} onChange={v => setTxnModal(p => ({ ...p, data: { ...p.data, amount: v } }))} placeholder="0.00" min="0" step="0.01" />
          <Field label="Category" type="select" value={txnModal.data.category_id} onChange={v => setTxnModal(p => ({ ...p, data: { ...p.data, category_id: v } }))}
            options={categories.filter(c => c.type === txnModal.data.type).map(c => ({ value: c.id, label: `${c.icon} ${c.name}` }))} />
          <Field label="Date" type="date" value={txnModal.data.date} onChange={v => setTxnModal(p => ({ ...p, data: { ...p.data, date: v } }))} />
          <Field label="Description" value={txnModal.data.description} onChange={v => setTxnModal(p => ({ ...p, data: { ...p.data, description: v } }))} placeholder="Brief description" />
          <Field label="Notes (optional)" type="textarea" value={txnModal.data.notes} onChange={v => setTxnModal(p => ({ ...p, data: { ...p.data, notes: v } }))} placeholder="Additional notes..." />
          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
            <button onClick={() => setTxnModal(null)} style={{ flex: 1, padding: "11px", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
            <button onClick={saveTxn} style={{ flex: 2, padding: "11px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontFamily: "inherit", fontWeight: 600, fontSize: 14 }}>
              {txnModal.mode === "add" ? "Add Transaction" : "Save Changes"}
            </button>
          </div>
        </Modal>
      )}

      {/* ── CATEGORY MODAL ── */}
      {catModal && (
        <Modal title={`${catModal.mode === "add" ? "New" : "Edit"} Category`} onClose={() => setCatModal(null)}>
          <Field label="Name" value={catModal.data.name} onChange={v => setCatModal(p => ({ ...p, data: { ...p.data, name: v } }))} placeholder="Category name" />
          <Field label="Type" type="select" value={catModal.data.type} onChange={v => setCatModal(p => ({ ...p, data: { ...p.data, type: v } }))}
            options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} />
          <Field label="Icon (emoji)" value={catModal.data.icon} onChange={v => setCatModal(p => ({ ...p, data: { ...p.data, icon: v } }))} placeholder="💡" />
          <Field label="Color (hex)" value={catModal.data.color} onChange={v => setCatModal(p => ({ ...p, data: { ...p.data, color: v } }))} placeholder="#5B8DEF" />
          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
            <button onClick={() => setCatModal(null)} style={{ flex: 1, padding: "11px", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
            <button onClick={saveCat} style={{ flex: 2, padding: "11px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Save Category</button>
          </div>
        </Modal>
      )}

      {/* ── BUDGET MODAL ── */}
      {budgetModal && (
        <Modal title={`${budgetModal.mode === "add" ? "Set" : "Edit"} Budget`} onClose={() => setBudgetModal(null)}>
          <Field label="Budget Amount ($)" type="number" value={budgetModal.data.amount} onChange={v => setBudgetModal(p => ({ ...p, data: { ...p.data, amount: v } }))} placeholder="0.00" min="0" />
          <Field label="Month" type="month" value={budgetModal.data.month} onChange={v => setBudgetModal(p => ({ ...p, data: { ...p.data, month: v } }))} />
          <Field label="Category (leave blank for overall)" type="select" value={budgetModal.data.category_id || ""} onChange={v => setBudgetModal(p => ({ ...p, data: { ...p.data, category_id: v } }))}
            options={[{ value: "", label: "— Overall Budget —" }, ...categories.filter(c => c.type === "expense").map(c => ({ value: c.id, label: `${c.icon} ${c.name}` }))]} />
          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
            <button onClick={() => setBudgetModal(null)} style={{ flex: 1, padding: "11px", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
            <button onClick={saveBudget} style={{ flex: 2, padding: "11px", background: "linear-gradient(135deg, var(--accent), var(--accent2))", border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Save Budget</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
