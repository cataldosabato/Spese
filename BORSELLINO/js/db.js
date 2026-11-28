/* ============================================================
   Borsellino — Local Storage Data Engine (100% Client-Side)
   ============================================================ */
(function () {
  const STORAGE_KEY = 'borsellino_data_v1';

  const DEFAULT_ACCOUNTS = [
    { id: 'acc_card', name: 'Carta / Banca', icon: '💳', color: '#0D9488', initialBalance: 0 },
    { id: 'acc_cash', name: 'Contanti', icon: '💵', color: '#10B981', initialBalance: 0 },
    { id: 'acc_save', name: 'Risparmi', icon: '🏦', color: '#3B82F6', initialBalance: 0 }
  ];

  const DEFAULT_CATEGORIES = [
    // Expense
    { id: 'cat_groceries', name: 'Spesa', icon: '🛒', color: '#0D9488', type: 'expense' },
    { id: 'cat_food', name: 'Bar & Cibo', icon: '🍕', color: '#F59E0B', type: 'expense' },
    { id: 'cat_transport', name: 'Trasporti', icon: '🚗', color: '#3B82F6', type: 'expense' },
    { id: 'cat_home', name: 'Casa & Bollette', icon: '🏠', color: '#8B5CF6', type: 'expense' },
    { id: 'cat_health', name: 'Salute', icon: '💊', color: '#EC4899', type: 'expense' },
    { id: 'cat_fun', name: 'Svago', icon: '🎬', color: '#F97316', type: 'expense' },
    { id: 'cat_shopping', name: 'Shopping', icon: '🛍️', color: '#E11D48', type: 'expense' },
    { id: 'cat_subs', name: 'Abbonamenti', icon: '📱', color: '#6366F1', type: 'expense' },
    { id: 'cat_other_exp', name: 'Altro', icon: '📦', color: '#64748B', type: 'expense' },
    // Income
    { id: 'cat_salary', name: 'Stipendio', icon: '💼', color: '#10B981', type: 'income' },
    { id: 'cat_freelance', name: 'Extra / Freelance', icon: '💻', color: '#14B8A6', type: 'income' },
    { id: 'cat_gift', name: 'Regali', icon: '🎁', color: '#F59E0B', type: 'income' },
    { id: 'cat_refund', name: 'Rimborsi', icon: '↩️', color: '#3B82F6', type: 'income' },
    { id: 'cat_other_inc', name: 'Altre entrate', icon: '✨', color: '#8B5CF6', type: 'income' }
  ];

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function currentMonthISO() {
    return todayISO().slice(0, 7);
  }

  function createEmptyState() {
    return {
      version: 1,
      settings: {
        currency: 'EUR',
        theme: 'auto',
        privacyMode: false,
        pinHash: null,
        globalBudget: 0,
        lastBackupAt: null
      },
      accounts: JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS)),
      categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
      transactions: [],
      budgets: {},
      recurring: [],
      goals: []
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createEmptyState();
        save(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      return normalizeState(parsed);
    } catch (err) {
      console.error('Errore lettura localStorage:', err);
      return createEmptyState();
    }
  }

  function normalizeState(input) {
    const base = createEmptyState();
    if (!input || typeof input !== 'object') return base;
    return {
      version: 1,
      settings: { ...base.settings, ...(input.settings || {}) },
      accounts: Array.isArray(input.accounts) && input.accounts.length ? input.accounts : base.accounts,
      categories: Array.isArray(input.categories) && input.categories.length ? input.categories : base.categories,
      transactions: Array.isArray(input.transactions) ? input.transactions : [],
      budgets: input.budgets && typeof input.budgets === 'object' ? input.budgets : {},
      recurring: Array.isArray(input.recurring) ? input.recurring : [],
      goals: Array.isArray(input.goals) ? input.goals : []
    };
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getAccountBalance(state, accountId) {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) return 0;
    let bal = Number(acc.initialBalance) || 0;
    for (const tx of state.transactions) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income' && tx.accountId === accountId) bal += amt;
      else if (tx.type === 'expense' && tx.accountId === accountId) bal -= amt;
      else if (tx.type === 'transfer') {
        if (tx.accountId === accountId) bal -= amt;
        if (tx.toAccountId === accountId) bal += amt;
      }
    }
    return Math.round(bal * 100) / 100;
  }

  function getTotalBalance(state) {
    let sum = 0;
    for (const acc of state.accounts) {
      sum += getAccountBalance(state, acc.id);
    }
    return Math.round(sum * 100) / 100;
  }

  function getPendingRecurring(state) {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const todayDay = now.getDate();
    return state.recurring.filter((r) => {
      if (r.active === false) return false;
      if (r.lastGeneratedMonth === ym) return false;
      return Number(r.dayOfMonth) <= todayDay;
    });
  }

  async function hashPin(pin) {
    const str = `borsellino_pin_salt_v1::${pin}`;
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(str);
      const hashBuf = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    // Deterministic fallback for non-HTTPS file:// previews
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fnv_' + (h >>> 0).toString(16);
  }

  function exportJSON(state) {
    const payload = {
      app: 'Borsellino',
      exportedAt: new Date().toISOString(),
      data: state
    };
    return JSON.stringify(payload, null, 2);
  }

  function parseImportedJSON(rawText) {
    const parsed = JSON.parse(rawText);
    const candidate = parsed && parsed.data ? parsed.data : parsed;
    if (!candidate || !Array.isArray(candidate.transactions) || !Array.isArray(candidate.accounts)) {
      throw new Error('Il file selezionato non è un backup valido di Borsellino.');
    }
    return normalizeState(candidate);
  }

  function exportCSV(state) {
    const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
    const accMap = new Map(state.accounts.map((a) => [a.id, a.name]));
    const typeLabel = { expense: 'Uscita', income: 'Entrata', transfer: 'Giroconto' };

    const escCsv = (val) => {
      const s = String(val == null ? '' : val);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const rows = [
      ['Data', 'Tipo', 'Importo (€)', 'Categoria', 'Conto', 'Conto Destinazione', 'Note'].map(escCsv).join(';')
    ];

    const sorted = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date));
    for (const tx of sorted) {
      const signedAmt = tx.type === 'expense' ? -Math.abs(tx.amount) : Math.abs(tx.amount);
      rows.push(
        [
          tx.date,
          typeLabel[tx.type] || tx.type,
          signedAmt.toFixed(2).replace('.', ','),
          tx.type === 'transfer' ? 'Giroconto' : (catMap.get(tx.categoryId) || 'Altro'),
          accMap.get(tx.accountId) || '',
          tx.toAccountId ? (accMap.get(tx.toAccountId) || '') : '',
          tx.note || ''
        ].map(escCsv).join(';')
      );
    }
    // UTF-8 BOM for clean Excel compatibility on Italian systems
    return '\uFEFF' + rows.join('\r\n');
  }

  function buildSampleData() {
    const state = createEmptyState();
    state.accounts[0].initialBalance = 1450;
    state.accounts[1].initialBalance = 180;
    state.accounts[2].initialBalance = 3200;

    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth(); // 0-indexed

    const mkDate = (monthOffset, day) => {
      const d = new Date(y, m + monthOffset, Math.min(day, 28));
      const yy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yy}-${mm}-${dd}`;
    };

    const todayDay = Math.min(now.getDate(), 28);
    const txs = [
      // 2 months ago
      { type: 'income', amount: 1850, categoryId: 'cat_salary', accountId: 'acc_card', date: mkDate(-2, 2), note: 'Stipendio mensile' },
      { type: 'expense', amount: 650, categoryId: 'cat_home', accountId: 'acc_card', date: mkDate(-2, 4), note: 'Affitto' },
      { type: 'expense', amount: 245.5, categoryId: 'cat_groceries', accountId: 'acc_card', date: mkDate(-2, 9), note: 'Supermercato' },
      { type: 'expense', amount: 88, categoryId: 'cat_food', accountId: 'acc_cash', date: mkDate(-2, 14), note: 'Cena con amici' },
      { type: 'expense', amount: 62, categoryId: 'cat_transport', accountId: 'acc_card', date: mkDate(-2, 19), note: 'Benzina' },
      { type: 'expense', amount: 110, categoryId: 'cat_shopping', accountId: 'acc_card', date: mkDate(-2, 23), note: 'Scarpe' },
      { type: 'transfer', amount: 300, categoryId: '', accountId: 'acc_card', toAccountId: 'acc_save', date: mkDate(-2, 25), note: 'Risparmio mensile' },

      // Last month
      { type: 'income', amount: 1850, categoryId: 'cat_salary', accountId: 'acc_card', date: mkDate(-1, 2), note: 'Stipendio mensile' },
      { type: 'income', amount: 220, categoryId: 'cat_freelance', accountId: 'acc_card', date: mkDate(-1, 16), note: 'Consulenza weekend' },
      { type: 'expense', amount: 650, categoryId: 'cat_home', accountId: 'acc_card', date: mkDate(-1, 4), note: 'Affitto' },
      { type: 'expense', amount: 94.3, categoryId: 'cat_home', accountId: 'acc_card', date: mkDate(-1, 8), note: 'Bolletta luce' },
      { type: 'expense', amount: 278.4, categoryId: 'cat_groceries', accountId: 'acc_card', date: mkDate(-1, 11), note: 'Spesa settimanale' },
      { type: 'expense', amount: 54, categoryId: 'cat_food', accountId: 'acc_cash', date: mkDate(-1, 15), note: 'Pizzeria e caffè' },
      { type: 'expense', amount: 39.9, categoryId: 'cat_subs', accountId: 'acc_card', date: mkDate(-1, 18), note: 'Palestra + streaming' },
      { type: 'expense', amount: 75, categoryId: 'cat_fun', accountId: 'acc_card', date: mkDate(-1, 22), note: 'Cinema e concerto' },
      { type: 'transfer', amount: 350, categoryId: '', accountId: 'acc_card', toAccountId: 'acc_save', date: mkDate(-1, 26), note: 'Accantonamento' },

      // Current month
      { type: 'income', amount: 1850, categoryId: 'cat_salary', accountId: 'acc_card', date: mkDate(0, 1), note: 'Stipendio mensile' },
      { type: 'expense', amount: 650, categoryId: 'cat_home', accountId: 'acc_card', date: mkDate(0, Math.min(3, todayDay)), note: 'Affitto' },
      { type: 'expense', amount: 86.2, categoryId: 'cat_groceries', accountId: 'acc_card', date: mkDate(0, Math.max(1, todayDay - 4)), note: 'Supermercato Esselunga' },
      { type: 'expense', amount: 18.5, categoryId: 'cat_food', accountId: 'acc_cash', date: mkDate(0, Math.max(1, todayDay - 2)), note: 'Pranzo veloce' },
      { type: 'expense', amount: 52, categoryId: 'cat_transport', accountId: 'acc_card', date: mkDate(0, Math.max(1, todayDay - 1)), note: 'Rifornimento carburante' },
      { type: 'expense', amount: 64.9, categoryId: 'cat_groceries', accountId: 'acc_card', date: mkDate(0, todayDay), note: 'Spesa alimentare' },
      { type: 'expense', amount: 4.8, categoryId: 'cat_food', accountId: 'acc_cash', date: mkDate(0, todayDay), note: 'Colazione bar' }
    ];

    state.transactions = txs.map((t, i) => ({
      id: uid('tx') + i,
      ...t,
      createdAt: Date.now() - (txs.length - i) * 60000
    }));

    state.settings.globalBudget = 1350;
    state.budgets = {
      cat_groceries: 300,
      cat_food: 140,
      cat_transport: 120,
      cat_fun: 100
    };

    const ym = currentMonthISO();
    state.recurring = [
      { id: uid('rec'), name: 'Stipendio', type: 'income', amount: 1850, categoryId: 'cat_salary', accountId: 'acc_card', dayOfMonth: 1, active: true, lastGeneratedMonth: ym },
      { id: uid('rec'), name: 'Affitto casa', type: 'expense', amount: 650, categoryId: 'cat_home', accountId: 'acc_card', dayOfMonth: 3, active: true, lastGeneratedMonth: ym },
      { id: uid('rec'), name: 'Palestra & Abbonamenti', type: 'expense', amount: 39.9, categoryId: 'cat_subs', accountId: 'acc_card', dayOfMonth: Math.max(1, Math.min(todayDay, 28)), active: true, lastGeneratedMonth: null }
    ];

    state.goals = [
      { id: uid('goal'), name: 'Fondo Emergenze', icon: '🛡️', target: 5000, saved: 3200, deadline: `${y + 1}-06-30`, color: '#0D9488' },
      { id: uid('goal'), name: 'Vacanze Estive', icon: '✈️', target: 1500, saved: 620, deadline: `${y + 1}-07-15`, color: '#3B82F6' }
    ];

    return state;
  }

  window.BorsellinoDB = {
    uid,
    todayISO,
    currentMonthISO,
    createEmptyState,
    load,
    save,
    getAccountBalance,
    getTotalBalance,
    getPendingRecurring,
    hashPin,
    exportJSON,
    parseImportedJSON,
    exportCSV,
    buildSampleData
  };
})();
