/* ============================================================
   Borsellino — Main Application Controller
   ============================================================ */
(function () {
  const DB = window.BorsellinoDB;
  const Charts = window.BorsellinoCharts;

  let state = DB.load();

  const ui = {
    tab: 'home',
    plansSubTab: 'budgets', // budgets | recurring | goals
    month: DB.currentMonthISO(), // YYYY-MM
    recapMode: 'month', // month | year
    recapYear: new Date().getFullYear(),
    txSearch: '',
    txType: 'all', // all | expense | income | transfer
    txCategory: 'all',
    txAccount: 'all',
    txAllMonths: false,
    pinMode: null, // 'unlock' | 'setup-1' | 'setup-2' | 'remove'
    pinBuffer: '',
    pinTemp: '',
    unlocked: false
  };

  // DOM References
  const $main = document.getElementById('app-main');
  const $modalBackdrop = document.getElementById('modal-backdrop');
  const $modalTitle = document.getElementById('modal-title');
  const $modalBody = document.getElementById('modal-body');
  const $toastContainer = document.getElementById('toast-container');
  const $btnPrivacy = document.getElementById('btn-privacy');
  const $eyeOpen = document.getElementById('icon-eye-open');
  const $eyeClosed = document.getElementById('icon-eye-closed');
  const $offlineBadge = document.getElementById('offline-badge');
  const $importInput = document.getElementById('import-file-input');

  // PIN DOM
  const $pinOverlay = document.getElementById('pin-overlay');
  const $pinTitle = document.getElementById('pin-title');
  const $pinSubtitle = document.getElementById('pin-subtitle');
  const $pinDots = document.getElementById('pin-dots');
  const $pinError = document.getElementById('pin-error');
  const $pinCancel = document.getElementById('pin-cancel');

  // ---------- Helpers ----------
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount, opts = {}) {
    if (state.settings.privacyMode && !opts.forceShow) {
      return '•••• €';
    }
    const val = Number(amount) || 0;
    const abs = Math.abs(val);
    const formatted = abs.toLocaleString('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    const sign = opts.signed
      ? (val > 0 ? '+' : val < 0 ? '-' : '')
      : (val < 0 ? '-' : '');
    return `${sign}${formatted} €`;
  }

  function formatCompact(amount) {
    const n = Number(amount) || 0;
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k€`;
    return `${Math.round(n)}€`;
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  }

  function formatShortMonth(ym) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '');
  }

  function shiftMonth(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatDayHeader(isoDate) {
    const today = DB.todayISO();
    const yestDate = new Date();
    yestDate.setDate(yestDate.getDate() - 1);
    const yest = `${yestDate.getFullYear()}-${String(yestDate.getMonth() + 1).padStart(2, '0')}-${String(yestDate.getDate()).padStart(2, '0')}`;
    if (isoDate === today) return 'Oggi';
    if (isoDate === yest) return 'Ieri';
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('it-IT', {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    });
  }

  function getCategory(id) {
    return state.categories.find((c) => c.id === id) || {
      id: 'unknown',
      name: 'Altro',
      icon: '📦',
      color: '#64748B',
      type: 'expense'
    };
  }

  function getAccount(id) {
    return state.accounts.find((a) => a.id === id) || {
      id: 'unknown',
      name: 'Conto',
      icon: '💳',
      color: '#0D9488'
    };
  }

  function persist() {
    DB.save(state);
  }

  function applyTheme() {
    const t = state.settings.theme || 'auto';
    if (t === 'auto') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', t);
    }
  }

  function syncPrivacyUI() {
    const hidden = Boolean(state.settings.privacyMode);
    $eyeOpen.classList.toggle('hidden', hidden);
    $eyeClosed.classList.toggle('hidden', !hidden);
    $btnPrivacy.classList.toggle('active', hidden);
  }

  function updateOnlineBadge() {
    $offlineBadge.textContent = navigator.onLine ? '100% Locale' : 'Modalità Offline';
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function showToast(message, actionLabel, actionFn) {
    $toastContainer.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(message)}</span>`;
    if (actionLabel && typeof actionFn === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        el.remove();
        actionFn();
      });
      el.appendChild(btn);
    }
    $toastContainer.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.remove();
    }, actionLabel ? 5000 : 2800);
  }

  // ---------- Modal Sheet ----------
  function openModal(title, htmlContent, onBind) {
    $modalTitle.textContent = title;
    $modalBody.innerHTML = htmlContent;
    $modalBackdrop.classList.remove('hidden');
    $modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (typeof onBind === 'function') onBind($modalBody);
  }

  function closeModal() {
    $modalBackdrop.classList.add('hidden');
    $modalBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    $modalBody.innerHTML = '';
  }

  document.getElementById('modal-close').addEventListener('click', closeModal);
  $modalBackdrop.addEventListener('click', (e) => {
    if (e.target === $modalBackdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$modalBackdrop.classList.contains('hidden')) {
      closeModal();
    }
  });

  // ---------- Calculations ----------
  function getMonthSummary(ym) {
    let income = 0;
    let expense = 0;
    const byCategory = {};

    for (const tx of state.transactions) {
      if (!tx.date || !tx.date.startsWith(ym)) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') income += amt;
      else if (tx.type === 'expense') {
        expense += amt;
        byCategory[tx.categoryId] = (byCategory[tx.categoryId] || 0) + amt;
      }
    }
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net: Math.round((income - expense) * 100) / 100,
      byCategory
    };
  }

  function getYearSummary(year) {
    const prefix = `${year}-`;
    let income = 0;
    let expense = 0;
    const byCategory = {};
    for (const tx of state.transactions) {
      if (!tx.date || !tx.date.startsWith(prefix)) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') income += amt;
      else if (tx.type === 'expense') {
        expense += amt;
        byCategory[tx.categoryId] = (byCategory[tx.categoryId] || 0) + amt;
      }
    }
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net: Math.round((income - expense) * 100) / 100,
      byCategory
    };
  }

  function daysLeftInMonth(ym) {
    const now = new Date();
    const curYM = DB.currentMonthISO();
    const [y, m] = ym.split('-').map(Number);
    const totalDays = new Date(y, m, 0).getDate();
    if (ym !== curYM) return totalDays;
    return Math.max(1, totalDays - now.getDate() + 1);
  }

  // ---------- Render Router ----------
  function render() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === ui.tab);
    });

    if (ui.tab === 'home') renderHome();
    else if (ui.tab === 'transactions') renderTransactions();
    else if (ui.tab === 'recap') renderRecap();
    else if (ui.tab === 'plans') renderPlans();
  }

  // ---------- VIEW 1: HOME ----------
  function renderHome() {
    const totalBal = DB.getTotalBalance(state);
    const curYM = DB.currentMonthISO();
    const summary = getMonthSummary(curYM);
    const pendingRec = DB.getPendingRecurring(state);

    // Check budgets near/over limit
    const budgetAlerts = [];
    for (const [catId, limit] of Object.entries(state.budgets)) {
      if (!limit || limit <= 0) continue;
      const spent = summary.byCategory[catId] || 0;
      const pct = (spent / limit) * 100;
      if (pct >= 85) {
        budgetAlerts.push({ cat: getCategory(catId), spent, limit, pct });
      }
    }

    // Backup reminder check
    const daysSinceBackup = state.settings.lastBackupAt
      ? Math.floor((Date.now() - state.settings.lastBackupAt) / 86400000)
      : 999;
    const showBackupReminder = state.transactions.length >= 6 && daysSinceBackup >= 14;

    const recent = [...state.transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 8);

    const accountsHtml = state.accounts.map((acc) => {
      const bal = DB.getAccountBalance(state, acc.id);
      return `
        <button type="button" class="account-pill-card" data-open-account="${esc(acc.id)}">
          <div class="account-pill-head">
            <span>${esc(acc.icon)}</span>
            <span>${esc(acc.name)}</span>
          </div>
          <div class="account-pill-bal num">${formatMoney(bal)}</div>
        </button>
      `;
    }).join('');

    let alertsHtml = '';
    if (pendingRec.length > 0) {
      const names = pendingRec.map((r) => r.name).slice(0, 2).join(', ');
      const extra = pendingRec.length > 2 ? ` +${pendingRec.length - 2}` : '';
      alertsHtml += `
        <div class="alert-banner info">
          <div class="alert-icon">🔁</div>
          <div class="alert-content">
            <div class="alert-title">${pendingRec.length} ricorrenz${pendingRec.length === 1 ? 'a' : 'e'} in scadenza</div>
            <div class="alert-desc">${esc(names + extra)}</div>
          </div>
          <button type="button" class="btn-xs" id="btn-apply-pending-rec">Registra</button>
        </div>
      `;
    }
    if (budgetAlerts.length > 0) {
      const top = budgetAlerts.sort((a, b) => b.pct - a.pct)[0];
      const isOver = top.pct >= 100;
      alertsHtml += `
        <div class="alert-banner ${isOver ? 'danger' : ''}">
          <div class="alert-icon">${isOver ? '🚨' : '⚠️'}</div>
          <div class="alert-content">
            <div class="alert-title">Budget ${esc(top.cat.name)} al ${Math.round(top.pct)}%</div>
            <div class="alert-desc">${formatMoney(top.spent)} su ${formatMoney(top.limit)}</div>
          </div>
          <button type="button" class="btn-xs" data-goto-plans="budgets">Vedi</button>
        </div>
      `;
    }
    if (showBackupReminder) {
      alertsHtml += `
        <div class="alert-banner">
          <div class="alert-icon">💾</div>
          <div class="alert-content">
            <div class="alert-title">Salva una copia di backup</div>
            <div class="alert-desc">${state.settings.lastBackupAt ? `Ultimo backup ${daysSinceBackup} giorni fa` : 'Nessun backup ancora esportato'}</div>
          </div>
          <button type="button" class="btn-xs" id="btn-quick-backup">Esporta</button>
        </div>
      `;
    }

    const recentHtml = recent.length
      ? `<div class="tx-list">${recent.map((tx) => renderTxRow(tx, true)).join('')}</div>`
      : `
        <div class="empty-state">
          <div class="empty-state-icon">👛</div>
          <h3>Il tuo Borsellino è pronto</h3>
          <p>Registra la tua prima spesa o entrata con il tasto <strong>+</strong>, oppure carica dei dati di esempio per esplorare i grafici.</p>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="btn-first-tx">+ Aggiungi</button>
            <button type="button" class="btn btn-secondary" id="btn-load-demo">Carica demo</button>
          </div>
        </div>
      `;

    $main.innerHTML = `
      <section class="hero-card">
        <div class="hero-top">
          <span>Saldo totale</span>
          <span class="hero-pill num">Mese: ${formatMoney(summary.net, { signed: true })}</span>
        </div>
        <div class="hero-balance num">${formatMoney(totalBal)}</div>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="hero-stat-label">↗ Entrate (${formatShortMonth(curYM)})</div>
            <div class="hero-stat-val num">${formatMoney(summary.income)}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-label">↘ Uscite (${formatShortMonth(curYM)})</div>
            <div class="hero-stat-val num">${formatMoney(summary.expense)}</div>
          </div>
        </div>
      </section>

      <section class="quick-actions">
        <button type="button" class="quick-btn" data-quick-type="expense">
          <span class="qb-dot" style="background:var(--expense-bg); color:var(--expense);">−</span>
          <span>Spesa</span>
        </button>
        <button type="button" class="quick-btn" data-quick-type="income">
          <span class="qb-dot" style="background:var(--income-bg); color:var(--income);">+</span>
          <span>Entrata</span>
        </button>
        <button type="button" class="quick-btn" data-quick-type="transfer">
          <span class="qb-dot" style="background:var(--transfer-bg); color:var(--transfer);">⇄</span>
          <span>Giroconto</span>
        </button>
      </section>

      ${alertsHtml}

      <section>
        <div class="section-head">
          <h2 class="section-title">I tuoi conti</h2>
          <button type="button" class="link-btn" id="btn-manage-accounts">Gestisci</button>
        </div>
        <div class="accounts-strip">${accountsHtml}</div>
      </section>

      <section>
        <div class="section-head">
          <h2 class="section-title">Ultimi movimenti</h2>
          ${recent.length ? '<button type="button" class="link-btn" id="btn-see-all-tx">Vedi tutti</button>' : ''}
        </div>
        ${recentHtml}
      </section>
    `;

    // Bind events
    $main.querySelectorAll('[data-quick-type]').forEach((btn) => {
      btn.addEventListener('click', () => openTransactionModal({ defaultType: btn.dataset.quickType }));
    });
    $main.querySelectorAll('[data-open-account]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.txAccount = btn.dataset.openAccount;
        ui.txAllMonths = false;
        ui.tab = 'transactions';
        render();
      });
    });
    const manageBtn = document.getElementById('btn-manage-accounts');
    if (manageBtn) manageBtn.addEventListener('click', openAccountsManager);

    const seeAllBtn = document.getElementById('btn-see-all-tx');
    if (seeAllBtn) seeAllBtn.addEventListener('click', () => { ui.tab = 'transactions'; render(); });

    const applyRecBtn = document.getElementById('btn-apply-pending-rec');
    if (applyRecBtn) applyRecBtn.addEventListener('click', applyPendingRecurring);

    const gotoPlansBtn = $main.querySelector('[data-goto-plans]');
    if (gotoPlansBtn) {
      gotoPlansBtn.addEventListener('click', () => {
        ui.plansSubTab = gotoPlansBtn.dataset.gotoPlans;
        ui.tab = 'plans';
        render();
      });
    }

    const quickBackupBtn = document.getElementById('btn-quick-backup');
    if (quickBackupBtn) quickBackupBtn.addEventListener('click', downloadJSONBackup);

    const firstTxBtn = document.getElementById('btn-first-tx');
    if (firstTxBtn) firstTxBtn.addEventListener('click', () => openTransactionModal({ defaultType: 'expense' }));

    const demoBtn = document.getElementById('btn-load-demo');
    if (demoBtn) {
      demoBtn.addEventListener('click', () => {
        state = DB.buildSampleData();
        persist();
        render();
        showToast('Dati di esempio caricati! Puoi azzerarli dalle Impostazioni.');
      });
    }

    bindTxRowClicks();
  }

  function renderTxRow(tx, showDate = false) {
    const isTransfer = tx.type === 'transfer';
    const cat = isTransfer
      ? { name: 'Giroconto', icon: '⇄', color: '#3B82F6' }
      : getCategory(tx.categoryId);
    const acc = getAccount(tx.accountId);
    const toAcc = isTransfer ? getAccount(tx.toAccountId) : null;

    const title = tx.note && tx.note.trim() ? tx.note.trim() : cat.name;
    const metaParts = [];
    if (tx.note && tx.note.trim() && !isTransfer) metaParts.push(cat.name);
    metaParts.push(isTransfer ? `${acc.name} → ${toAcc.name}` : acc.name);
    if (showDate) metaParts.push(formatDayHeader(tx.date));

    const amountClass = tx.type === 'income'
      ? 'text-income'
      : tx.type === 'expense'
        ? 'text-expense'
        : 'text-transfer';
    const signedAmount = tx.type === 'income'
      ? formatMoney(tx.amount, { signed: true })
      : tx.type === 'expense'
        ? formatMoney(-tx.amount, { signed: true })
        : formatMoney(tx.amount);

    return `
      <button type="button" class="tx-item" data-tx-id="${esc(tx.id)}">
        <div class="tx-icon" style="background:${cat.color}20; color:${cat.color};">${esc(cat.icon)}</div>
        <div class="tx-info">
          <div class="tx-title">${esc(title)}</div>
          <div class="tx-meta">${esc(metaParts.join(' • '))}</div>
        </div>
        <div class="tx-amount num ${amountClass}">${signedAmount}</div>
      </button>
    `;
  }

  function bindTxRowClicks() {
    $main.querySelectorAll('[data-tx-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = state.transactions.find((t) => t.id === btn.dataset.txId);
        if (tx) openTransactionModal({ tx });
      });
    });
  }

  // ---------- VIEW 2: TRANSACTIONS ----------
  function renderTransactions() {
    const q = ui.txSearch.trim().toLowerCase();
    const filtered = state.transactions
      .filter((tx) => {
        if (!ui.txAllMonths && (!tx.date || !tx.date.startsWith(ui.month))) return false;
        if (ui.txType !== 'all' && tx.type !== ui.txType) return false;
        if (ui.txCategory !== 'all' && tx.categoryId !== ui.txCategory) return false;
        if (ui.txAccount !== 'all' && tx.accountId !== ui.txAccount && tx.toAccountId !== ui.txAccount) return false;
        if (q) {
          const cat = getCategory(tx.categoryId);
          const acc = getAccount(tx.accountId);
          const hay = `${tx.note || ''} ${cat.name} ${acc.name} ${tx.amount}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));

    let totalIn = 0;
    let totalOut = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') totalIn += Number(tx.amount) || 0;
      else if (tx.type === 'expense') totalOut += Number(tx.amount) || 0;
    }

    // Group by date
    const groups = new Map();
    for (const tx of filtered) {
      if (!groups.has(tx.date)) groups.set(tx.date, []);
      groups.get(tx.date).push(tx);
    }

    let listHtml = '';
    if (filtered.length === 0) {
      listHtml = `
        <div class="empty-state">
          <div class="empty-state-icon">🔎</div>
          <h3>Nessun movimento trovato</h3>
          <p>Prova a cambiare mese o rimuovere qualche filtro.</p>
          ${(ui.txSearch || ui.txType !== 'all' || ui.txCategory !== 'all' || ui.txAccount !== 'all')
            ? '<button type="button" class="btn btn-secondary" id="btn-reset-filters">Resetta filtri</button>'
            : ''}
        </div>
      `;
    } else {
      for (const [date, items] of groups.entries()) {
        let dayNet = 0;
        for (const t of items) {
          if (t.type === 'income') dayNet += Number(t.amount) || 0;
          else if (t.type === 'expense') dayNet -= Number(t.amount) || 0;
        }
        listHtml += `
          <div class="tx-group">
            <div class="tx-day-header">
              <span>${esc(formatDayHeader(date))}</span>
              <span class="num">${formatMoney(dayNet, { signed: true })}</span>
            </div>
            <div class="tx-list">
              ${items.map((t) => renderTxRow(t, false)).join('')}
            </div>
          </div>
        `;
      }
    }

    const catOptions = [
      `<option value="all">Tutte le categorie</option>`,
      ...state.categories.map((c) => `<option value="${esc(c.id)}" ${ui.txCategory === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`)
    ].join('');

    const accOptions = [
      `<option value="all">Tutti i conti</option>`,
      ...state.accounts.map((a) => `<option value="${esc(a.id)}" ${ui.txAccount === a.id ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`)
    ].join('');

    $main.innerHTML = `
      <div class="period-bar">
        <button type="button" class="period-btn" id="tx-prev-month" ${ui.txAllMonths ? 'disabled style="opacity:0.4"' : ''}>‹</button>
        <button type="button" class="link-btn period-label" id="tx-toggle-all" title="Tocca per vedere tutti i periodi">
          ${ui.txAllMonths ? 'Tutti i periodi' : esc(formatMonthLabel(ui.month))}
        </button>
        <button type="button" class="period-btn" id="tx-next-month" ${ui.txAllMonths ? 'disabled style="opacity:0.4"' : ''}>›</button>
      </div>

      <div class="search-box">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="search" id="tx-search-input" placeholder="Cerca per nota, categoria, importo..." value="${esc(ui.txSearch)}">
      </div>

      <div class="chips-row">
        <button type="button" class="chip ${ui.txType === 'all' ? 'active' : ''}" data-filter-type="all">Tutti</button>
        <button type="button" class="chip ${ui.txType === 'expense' ? 'active' : ''}" data-filter-type="expense">Uscite</button>
        <button type="button" class="chip ${ui.txType === 'income' ? 'active' : ''}" data-filter-type="income">Entrate</button>
        <button type="button" class="chip ${ui.txType === 'transfer' ? 'active' : ''}" data-filter-type="transfer">Giroconti</button>
        <button type="button" class="chip ${ui.txAllMonths ? 'active' : ''}" id="chip-all-months">Storico completo</button>
      </div>

      <div class="filter-select-row">
        <select class="select-compact" id="filter-cat" aria-label="Filtra per categoria">${catOptions}</select>
        <select class="select-compact" id="filter-acc" aria-label="Filtra per conto">${accOptions}</select>
      </div>

      <div class="card" style="padding:12px 14px; display:flex; justify-content:space-between; align-items:center; font-size:13px;">
        <span class="muted">${filtered.length} moviment${filtered.length === 1 ? 'o' : 'i'}</span>
        <div style="display:flex; gap:12px; font-weight:700;" class="num">
          <span class="text-income">+${formatMoney(totalIn)}</span>
          <span class="text-expense">−${formatMoney(totalOut)}</span>
        </div>
      </div>

      ${listHtml}
    `;

    document.getElementById('tx-prev-month').addEventListener('click', () => {
      ui.month = shiftMonth(ui.month, -1);
      renderTransactions();
    });
    document.getElementById('tx-next-month').addEventListener('click', () => {
      ui.month = shiftMonth(ui.month, 1);
      renderTransactions();
    });
    const toggleAll = () => {
      ui.txAllMonths = !ui.txAllMonths;
      renderTransactions();
    };
    document.getElementById('tx-toggle-all').addEventListener('click', toggleAll);
    document.getElementById('chip-all-months').addEventListener('click', toggleAll);

    const searchInput = document.getElementById('tx-search-input');
    searchInput.addEventListener('input', (e) => {
      ui.txSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderTransactions();
      const el = document.getElementById('tx-search-input');
      if (el) {
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    });

    $main.querySelectorAll('[data-filter-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.txType = btn.dataset.filterType;
        renderTransactions();
      });
    });

    document.getElementById('filter-cat').addEventListener('change', (e) => {
      ui.txCategory = e.target.value;
      renderTransactions();
    });
    document.getElementById('filter-acc').addEventListener('change', (e) => {
      ui.txAccount = e.target.value;
      renderTransactions();
    });

    const resetBtn = document.getElementById('btn-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        ui.txSearch = '';
        ui.txType = 'all';
        ui.txCategory = 'all';
        ui.txAccount = 'all';
        renderTransactions();
      });
    }

    bindTxRowClicks();
  }

  // ---------- VIEW 3: RECAP ----------
  function renderRecap() {
    const isYear = ui.recapMode === 'year';
    const summary = isYear ? getYearSummary(ui.recapYear) : getMonthSummary(ui.month);
    const prevSummary = isYear
      ? getYearSummary(ui.recapYear - 1)
      : getMonthSummary(shiftMonth(ui.month, -1));

    const savingsRate = summary.income > 0
      ? Math.round(((summary.income - summary.expense) / summary.income) * 100)
      : 0;

    let expenseDiffText = 'Nessun dato precedente';
    if (prevSummary.expense > 0) {
      const diffPct = Math.round(((summary.expense - prevSummary.expense) / prevSummary.expense) * 100);
      expenseDiffText = diffPct > 0
        ? `+${diffPct}% vs ${isYear ? ui.recapYear - 1 : 'mese scorso'}`
        : `${diffPct}% vs ${isYear ? ui.recapYear - 1 : 'mese scorso'}`;
    }

    // Daily average & end-of-month projection
    let avgDaily = 0;
    let projectionText = '';
    let dailyBarsHtml = '';

    if (!isYear) {
      const [y, m] = ui.month.split('-').map(Number);
      const totalDays = new Date(y, m, 0).getDate();
      const isCurMonth = ui.month === DB.currentMonthISO();
      const elapsedDays = isCurMonth ? Math.max(1, new Date().getDate()) : totalDays;
      avgDaily = summary.expense / elapsedDays;
      const projected = avgDaily * totalDays;
      projectionText = isCurMonth
        ? `Stima fine mese: ${formatMoney(projected)}`
        : `${totalDays} giorni nel mese`;

      const dailyMap = {};
      for (const tx of state.transactions) {
        if (tx.type === 'expense' && tx.date && tx.date.startsWith(ui.month)) {
          const dayNum = Number(tx.date.slice(8, 10));
          dailyMap[dayNum] = (dailyMap[dayNum] || 0) + (Number(tx.amount) || 0);
        }
      }
      const peakVal = Math.max(0, ...Object.values(dailyMap));
      const daysArr = [];
      for (let d = 1; d <= totalDays; d++) {
        const exp = Math.round((dailyMap[d] || 0) * 100) / 100;
        daysArr.push({ day: d, expense: exp, isPeak: peakVal > 0 && exp === peakVal });
      }
      dailyBarsHtml = `
        <section class="card">
          <div class="section-head">
            <h2 class="section-title">Spese giorno per giorno</h2>
            <span class="muted" style="font-size:12px;">Picco in rosso</span>
          </div>
          ${Charts.renderDailySparkbars(daysArr, state.settings.privacyMode)}
        </section>
      `;
    } else {
      avgDaily = summary.expense / 12;
      projectionText = 'Media spese al mese';
    }

    // Category breakdown sorted descending
    const catItems = Object.entries(summary.byCategory)
      .map(([catId, amount]) => {
        const c = getCategory(catId);
        return {
          id: catId,
          name: c.name,
          icon: c.icon,
          color: c.color,
          amount: Math.round(amount * 100) / 100
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const catBreakdownHtml = catItems.map((item) => {
      const pct = summary.expense > 0 ? Math.round((item.amount / summary.expense) * 100) : 0;
      return `
        <button type="button" class="cat-row" data-recap-cat="${esc(item.id)}">
          <span style="font-size:20px;">${esc(item.icon)}</span>
          <div class="cat-row-bar-wrap">
            <div class="cat-row-top">
              <span>${esc(item.name)}</span>
              <span class="num">${formatMoney(item.amount)} <span class="muted" style="font-weight:600;">(${pct}%)</span></span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%; background:${item.color};"></div>
            </div>
          </div>
        </button>
      `;
    }).join('');

    // Trend chart data (6 months for month mode, 12 months for year mode)
    const trendSeries = [];
    if (isYear) {
      for (let m = 1; m <= 12; m++) {
        const ym = `${ui.recapYear}-${String(m).padStart(2, '0')}`;
        const ms = getMonthSummary(ym);
        trendSeries.push({
          label: formatShortMonth(ym),
          income: ms.income,
          expense: ms.expense,
          active: ym === DB.currentMonthISO()
        });
      }
    } else {
      for (let i = -5; i <= 0; i++) {
        const ym = shiftMonth(ui.month, i);
        const ms = getMonthSummary(ym);
        trendSeries.push({
          label: formatShortMonth(ym),
          income: ms.income,
          expense: ms.expense,
          active: i === 0
        });
      }
    }

    // Top 5 expenses in period
    const prefix = isYear ? `${ui.recapYear}-` : ui.month;
    const topExpenses = state.transactions
      .filter((t) => t.type === 'expense' && t.date && t.date.startsWith(prefix))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    $main.innerHTML = `
      <div class="segmented">
        <button type="button" class="${!isYear ? 'active' : ''}" data-recap-mode="month">Mensile</button>
        <button type="button" class="${isYear ? 'active' : ''}" data-recap-mode="year">Annuale</button>
      </div>

      <div class="period-bar">
        <button type="button" class="period-btn" id="recap-prev">‹</button>
        <span class="period-label">${isYear ? ui.recapYear : esc(formatMonthLabel(ui.month))}</span>
        <button type="button" class="period-btn" id="recap-next">›</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Entrate</div>
          <div class="kpi-value num text-income">${formatMoney(summary.income)}</div>
          <div class="kpi-sub">Periodo selezionato</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Uscite</div>
          <div class="kpi-value num text-expense">${formatMoney(summary.expense)}</div>
          <div class="kpi-sub">${esc(expenseDiffText)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Bilancio netto</div>
          <div class="kpi-value num ${summary.net >= 0 ? 'text-income' : 'text-expense'}">${formatMoney(summary.net, { signed: true })}</div>
          <div class="kpi-sub">Risparmio: ${savingsRate}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${isYear ? 'Media mensile' : 'Media giornaliera'}</div>
          <div class="kpi-value num">${formatMoney(avgDaily)}</div>
          <div class="kpi-sub">${esc(projectionText)}</div>
        </div>
      </div>

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">Spese per categoria</h2>
          <span class="muted" style="font-size:12px;">Tocca per filtrare</span>
        </div>
        <div class="donut-wrap">
          ${Charts.renderDonut(catItems, summary.expense, formatMoney, state.settings.privacyMode)}
          ${catItems.length ? `<div class="cat-breakdown">${catBreakdownHtml}</div>` : ''}
        </div>
      </section>

      <section class="card">
        <div class="section-head">
          <h2 class="section-title">${isYear ? `Andamento ${ui.recapYear}` : 'Ultimi 6 mesi'}</h2>
        </div>
        ${Charts.renderBarTrend(trendSeries, formatCompact, state.settings.privacyMode)}
      </section>

      ${dailyBarsHtml}

      ${topExpenses.length ? `
        <section>
          <div class="section-head">
            <h2 class="section-title">Spese più alte</h2>
          </div>
          <div class="tx-list">
            ${topExpenses.map((t) => renderTxRow(t, true)).join('')}
          </div>
        </section>
      ` : ''}
    `;

    $main.querySelectorAll('[data-recap-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.recapMode = btn.dataset.recapMode;
        renderRecap();
      });
    });

    document.getElementById('recap-prev').addEventListener('click', () => {
      if (isYear) ui.recapYear -= 1;
      else ui.month = shiftMonth(ui.month, -1);
      renderRecap();
    });
    document.getElementById('recap-next').addEventListener('click', () => {
      if (isYear) ui.recapYear += 1;
      else ui.month = shiftMonth(ui.month, 1);
      renderRecap();
    });

    $main.querySelectorAll('[data-recap-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.txCategory = btn.dataset.recapCat;
        ui.txType = 'expense';
        ui.txAllMonths = isYear;
        ui.tab = 'transactions';
        render();
      });
    });

    bindTxRowClicks();
  }

  // ---------- VIEW 4: PLANS (Budgets, Recurring, Goals) ----------
  function renderPlans() {
    let bodyHtml = '';
    if (ui.plansSubTab === 'budgets') bodyHtml = buildBudgetsSection();
    else if (ui.plansSubTab === 'recurring') bodyHtml = buildRecurringSection();
    else bodyHtml = buildGoalsSection();

    $main.innerHTML = `
      <div class="segmented">
        <button type="button" class="${ui.plansSubTab === 'budgets' ? 'active' : ''}" data-plans-tab="budgets">Budget</button>
        <button type="button" class="${ui.plansSubTab === 'recurring' ? 'active' : ''}" data-plans-tab="recurring">Ricorrenti</button>
        <button type="button" class="${ui.plansSubTab === 'goals' ? 'active' : ''}" data-plans-tab="goals">Obiettivi</button>
      </div>
      ${bodyHtml}
    `;

    $main.querySelectorAll('[data-plans-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.plansSubTab = btn.dataset.plansTab;
        renderPlans();
      });
    });

    bindPlansEvents();
  }

  function buildBudgetsSection() {
    const curYM = DB.currentMonthISO();
    const summary = getMonthSummary(curYM);
    const daysLeft = daysLeftInMonth(curYM);
    const globalLimit = Number(state.settings.globalBudget) || 0;
    const globalPct = globalLimit > 0 ? Math.min(100, Math.round((summary.expense / globalLimit) * 100)) : 0;
    const globalRealPct = globalLimit > 0 ? Math.round((summary.expense / globalLimit) * 100) : 0;
    const globalRem = globalLimit - summary.expense;
    const dailyAllowance = globalRem > 0 ? globalRem / daysLeft : 0;

    const badgeClass = (pct) => (pct >= 100 ? 'badge-over' : pct >= 80 ? 'badge-warn' : 'badge-ok');
    const barColor = (pct) => (pct >= 100 ? 'var(--expense)' : pct >= 80 ? 'var(--warning)' : 'var(--income)');

    const globalCard = `
      <div class="plan-card">
        <div class="plan-head">
          <div class="plan-left">
            <span style="font-size:22px;">🎯</span>
            <div>
              <div style="font-weight:750;">Budget mensile totale</div>
              <div class="muted" style="font-size:12px;">${esc(formatMonthLabel(curYM))}</div>
            </div>
          </div>
          <button type="button" class="link-btn" id="btn-edit-global-budget">${globalLimit > 0 ? 'Modifica' : 'Imposta'}</button>
        </div>
        ${globalLimit > 0 ? `
          <div class="progress-track" style="height:10px;">
            <div class="progress-fill" style="width:${globalPct}%; background:${barColor(globalRealPct)};"></div>
          </div>
          <div class="plan-meta">
            <span class="num">Speso <strong>${formatMoney(summary.expense)}</strong> / ${formatMoney(globalLimit)}</span>
            <span class="badge ${badgeClass(globalRealPct)}">${globalRealPct}%</span>
          </div>
          <div class="plan-meta" style="padding-top:4px; border-top:1px solid var(--border);">
            <span>${globalRem >= 0 ? `Residuo: ${formatMoney(globalRem)}` : `Sforato di ${formatMoney(-globalRem)}`}</span>
            <span class="num" style="font-weight:700; color:var(--accent);">${globalRem > 0 ? `${formatMoney(dailyAllowance)} / giorno (${daysLeft} gg)` : 'Tetto superato'}</span>
          </div>
        ` : `<p class="muted" style="margin:0; font-size:13px;">Imposta un tetto di spesa mensile per sapere esattamente quanto puoi spendere ogni giorno.</p>`}
      </div>
    `;

    const expenseCats = state.categories.filter((c) => c.type === 'expense');
    const budgetedEntries = expenseCats
      .filter((c) => Number(state.budgets[c.id]) > 0)
      .map((c) => {
        const limit = Number(state.budgets[c.id]);
        const spent = summary.byCategory[c.id] || 0;
        const realPct = Math.round((spent / limit) * 100);
        const pct = Math.min(100, realPct);
        const rem = limit - spent;
        return `
          <div class="plan-card" data-edit-cat-budget="${esc(c.id)}" style="cursor:pointer;">
            <div class="plan-head">
              <div class="plan-left">
                <span style="font-size:21px;">${esc(c.icon)}</span>
                <div>
                  <div style="font-weight:700;">${esc(c.name)}</div>
                  <div class="muted num" style="font-size:12px;">${rem >= 0 ? `Rimangono ${formatMoney(rem)}` : `Sforato di ${formatMoney(-rem)}`}</div>
                </div>
              </div>
              <span class="badge ${badgeClass(realPct)}">${realPct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%; background:${barColor(realPct)};"></div>
            </div>
            <div class="plan-meta num">
              <span>Speso: ${formatMoney(spent)}</span>
              <span>Limite: ${formatMoney(limit)}</span>
            </div>
          </div>
        `;
      }).join('');

    return `
      ${globalCard}
      <div class="section-head" style="margin-bottom:0;">
        <h2 class="section-title">Budget per categoria</h2>
        <button type="button" class="link-btn" id="btn-add-cat-budget">+ Imposta</button>
      </div>
      ${budgetedEntries || `
        <div class="empty-state">
          <div class="empty-state-icon">📏</div>
          <h3>Nessun budget di categoria</h3>
          <p>Imposta un limite mensile su Spesa, Bar & Cibo o Svago per tenere d'occhio le abitudini.</p>
          <button type="button" class="btn btn-primary" id="btn-add-cat-budget-empty">+ Imposta budget</button>
        </div>
      `}
    `;
  }

  function buildRecurringSection() {
    const curYM = DB.currentMonthISO();
    let fixedExp = 0;
    let fixedInc = 0;
    for (const r of state.recurring) {
      if (r.active === false) continue;
      if (r.type === 'income') fixedInc += Number(r.amount) || 0;
      else fixedExp += Number(r.amount) || 0;
    }

    const itemsHtml = state.recurring
      .slice()
      .sort((a, b) => a.dayOfMonth - b.dayOfMonth)
      .map((r) => {
        const cat = getCategory(r.categoryId);
        const acc = getAccount(r.accountId);
        const doneThisMonth = r.lastGeneratedMonth === curYM;
        return `
          <div class="plan-card">
            <div class="plan-head">
              <div class="plan-left">
                <div class="tx-icon" style="background:${cat.color}20; color:${cat.color};">${esc(cat.icon)}</div>
                <div style="min-width:0;">
                  <div style="font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(r.name)}</div>
                  <div class="muted" style="font-size:12px;">Ogni mese il ${r.dayOfMonth}° • ${esc(acc.name)}</div>
                </div>
              </div>
              <div style="text-align:right;">
                <div class="num ${r.type === 'income' ? 'text-income' : 'text-expense'}" style="font-weight:800;">
                  ${r.type === 'income' ? '+' : '−'}${formatMoney(r.amount)}
                </div>
                <span class="badge ${doneThisMonth ? 'badge-ok' : 'badge-info'}">${doneThisMonth ? 'Registrato' : 'In attesa'}</span>
              </div>
            </div>
            <div style="display:flex; gap:8px;">
              ${!doneThisMonth ? `<button type="button" class="btn btn-primary" style="padding:8px 10px; font-size:13px;" data-run-rec="${esc(r.id)}">Registra questo mese</button>` : ''}
              <button type="button" class="btn btn-secondary" style="padding:8px 10px; font-size:13px;" data-edit-rec="${esc(r.id)}">Modifica</button>
            </div>
          </div>
        `;
      }).join('');

    return `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Entrate fisse / mese</div>
          <div class="kpi-value num text-income">${formatMoney(fixedInc)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Spese fisse / mese</div>
          <div class="kpi-value num text-expense">${formatMoney(fixedExp)}</div>
        </div>
      </div>

      <div class="section-head" style="margin-bottom:0;">
        <h2 class="section-title">Abbonamenti e ricorrenze</h2>
        <button type="button" class="link-btn" id="btn-add-rec">+ Nuova</button>
      </div>

      ${itemsHtml || `
        <div class="empty-state">
          <div class="empty-state-icon">🔁</div>
          <h3>Nessun movimento ricorrente</h3>
          <p>Aggiungi stipendio, affitto, palestra o abbonamenti per registrarli ogni mese con un solo tocco.</p>
          <button type="button" class="btn btn-primary" id="btn-add-rec-empty">+ Aggiungi ricorrenza</button>
        </div>
      `}
    `;
  }

  function buildGoalsSection() {
    const totalSaved = state.goals.reduce((acc, g) => acc + (Number(g.saved) || 0), 0);
    const totalTarget = state.goals.reduce((acc, g) => acc + (Number(g.target) || 0), 0);

    const goalsHtml = state.goals.map((g) => {
      const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
      const remaining = Math.max(0, g.target - g.saved);
      return `
        <div class="plan-card">
          <div class="plan-head">
            <div class="plan-left">
              <div class="tx-icon" style="background:${g.color || '#0D9488'}20;">${esc(g.icon || '🎯')}</div>
              <div>
                <div style="font-weight:750;">${esc(g.name)}</div>
                <div class="muted" style="font-size:12px;">
                  ${g.deadline ? `Scadenza: ${esc(g.deadline)}` : 'Nessuna scadenza'}
                </div>
              </div>
            </div>
            <span class="badge ${pct >= 100 ? 'badge-ok' : 'badge-info'}">${pct}%</span>
          </div>
          <div class="progress-track" style="height:9px;">
            <div class="progress-fill" style="width:${pct}%; background:${g.color || 'var(--accent)'};"></div>
          </div>
          <div class="plan-meta num">
            <span>Risparmiati: <strong>${formatMoney(g.saved)}</strong></span>
            <span>Obiettivo: ${formatMoney(g.target)}</span>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-primary" style="padding:8px 10px; font-size:13px;" data-deposit-goal="${esc(g.id)}">${remaining > 0 ? '+ Versa' : 'Completato 🎉'}</button>
            <button type="button" class="btn btn-secondary" style="padding:8px 10px; font-size:13px;" data-edit-goal="${esc(g.id)}">Modifica</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${state.goals.length ? `
        <div class="card" style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div class="muted" style="font-size:12px; font-weight:600;">Totale nei salvadanai</div>
            <div class="num" style="font-size:21px; font-weight:800; color:var(--accent);">${formatMoney(totalSaved)}</div>
          </div>
          <div style="text-align:right;">
            <div class="muted" style="font-size:12px;">Target totale</div>
            <div class="num" style="font-weight:700;">${formatMoney(totalTarget)}</div>
          </div>
        </div>
      ` : ''}

      <div class="section-head" style="margin-bottom:0;">
        <h2 class="section-title">Obiettivi di risparmio</h2>
        <button type="button" class="link-btn" id="btn-add-goal">+ Nuovo</button>
      </div>

      ${goalsHtml || `
        <div class="empty-state">
          <div class="empty-state-icon">🐷</div>
          <h3>Crea il tuo primo salvadanaio</h3>
          <p>Tieni traccia di fondo emergenze, vacanze o acquisti importanti.</p>
          <button type="button" class="btn btn-primary" id="btn-add-goal-empty">+ Nuovo obiettivo</button>
        </div>
      `}
    `;
  }

  function bindPlansEvents() {
    const editGlobal = document.getElementById('btn-edit-global-budget');
    if (editGlobal) editGlobal.addEventListener('click', openGlobalBudgetModal);

    const addCat = document.getElementById('btn-add-cat-budget');
    if (addCat) addCat.addEventListener('click', () => openCategoryBudgetModal());
    const addCatEmpty = document.getElementById('btn-add-cat-budget-empty');
    if (addCatEmpty) addCatEmpty.addEventListener('click', () => openCategoryBudgetModal());

    $main.querySelectorAll('[data-edit-cat-budget]').forEach((el) => {
      el.addEventListener('click', () => openCategoryBudgetModal(el.dataset.editCatBudget));
    });

    const addRec = document.getElementById('btn-add-rec');
    if (addRec) addRec.addEventListener('click', () => openRecurringModal());
    const addRecEmpty = document.getElementById('btn-add-rec-empty');
    if (addRecEmpty) addRecEmpty.addEventListener('click', () => openRecurringModal());

    $main.querySelectorAll('[data-edit-rec]').forEach((el) => {
      el.addEventListener('click', () => {
        const rec = state.recurring.find((r) => r.id === el.dataset.editRec);
        if (rec) openRecurringModal(rec);
      });
    });

    $main.querySelectorAll('[data-run-rec]').forEach((el) => {
      el.addEventListener('click', () => {
        const rec = state.recurring.find((r) => r.id === el.dataset.runRec);
        if (rec) generateSingleRecurring(rec);
      });
    });

    const addGoal = document.getElementById('btn-add-goal');
    if (addGoal) addGoal.addEventListener('click', () => openGoalModal());
    const addGoalEmpty = document.getElementById('btn-add-goal-empty');
    if (addGoalEmpty) addGoalEmpty.addEventListener('click', () => openGoalModal());

    $main.querySelectorAll('[data-edit-goal]').forEach((el) => {
      el.addEventListener('click', () => {
        const g = state.goals.find((x) => x.id === el.dataset.editGoal);
        if (g) openGoalModal(g);
      });
    });

    $main.querySelectorAll('[data-deposit-goal]').forEach((el) => {
      el.addEventListener('click', () => {
        const g = state.goals.find((x) => x.id === el.dataset.depositGoal);
        if (g) openDepositGoalModal(g);
      });
    });
  }

  // ---------- MODAL: ADD / EDIT TRANSACTION ----------
  function openTransactionModal({ tx = null, defaultType = 'expense' } = {}) {
    const isEdit = Boolean(tx);
    let currentType = isEdit ? tx.type : defaultType;
    let selectedCat = isEdit ? tx.categoryId : null;

    const getDefaultCatForType = (type) => {
      const list = state.categories.filter((c) => c.type === type);
      return list.length ? list[0].id : '';
    };

    if (!selectedCat && currentType !== 'transfer') {
      selectedCat = getDefaultCatForType(currentType);
    }

    const renderBody = () => {
      const cats = state.categories.filter((c) => c.type === currentType);
      if (currentType !== 'transfer' && !cats.some((c) => c.id === selectedCat)) {
        selectedCat = cats.length ? cats[0].id : '';
      }

      const accOptions = (selId) => state.accounts
        .map((a) => `<option value="${esc(a.id)}" ${a.id === selId ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`)
        .join('');

      const defaultAcc = isEdit ? tx.accountId : (state.accounts[0]?.id || '');
      const defaultToAcc = isEdit && tx.toAccountId
        ? tx.toAccountId
        : (state.accounts[1]?.id || state.accounts[0]?.id || '');

      return `
        <form id="tx-form" style="display:flex; flex-direction:column; gap:14px;">
          <div class="segmented" id="tx-type-seg">
            <button type="button" data-t="expense" class="${currentType === 'expense' ? 'active' : ''}">Uscita</button>
            <button type="button" data-t="income" class="${currentType === 'income' ? 'active' : ''}">Entrata</button>
            <button type="button" data-t="transfer" class="${currentType === 'transfer' ? 'active' : ''}">Giroconto</button>
          </div>

          <div class="amount-input-wrap">
            <span class="amount-currency">€</span>
            <input type="text" inputmode="decimal" id="tx-amount" class="amount-input" placeholder="0,00" required value="${isEdit ? String(tx.amount).replace('.', ',') : ''}">
          </div>

          <div class="quick-amounts">
            <button type="button" class="quick-amt-chip" data-add-amt="5">+5 €</button>
            <button type="button" class="quick-amt-chip" data-add-amt="10">+10 €</button>
            <button type="button" class="quick-amt-chip" data-add-amt="20">+20 €</button>
            <button type="button" class="quick-amt-chip" data-add-amt="50">+50 €</button>
          </div>

          ${currentType !== 'transfer' ? `
            <div class="form-group">
              <label class="form-label">Categoria</label>
              <div class="cat-picker" id="tx-cat-picker">
                ${cats.map((c) => `
                  <button type="button" class="cat-pick-btn ${c.id === selectedCat ? 'selected' : ''}" data-cat-id="${esc(c.id)}">
                    <span class="cat-emoji">${esc(c.icon)}</span>
                    <span>${esc(c.name)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="tx-account">${currentType === 'transfer' ? 'Da conto' : 'Conto'}</label>
              <select id="tx-account" class="select">${accOptions(defaultAcc)}</select>
            </div>
            ${currentType === 'transfer' ? `
              <div class="form-group">
                <label class="form-label" for="tx-to-account">A conto</label>
                <select id="tx-to-account" class="select">${accOptions(defaultToAcc)}</select>
              </div>
            ` : `
              <div class="form-group">
                <label class="form-label" for="tx-date">Data</label>
                <input type="date" id="tx-date" class="input" required value="${isEdit ? esc(tx.date) : DB.todayISO()}">
              </div>
            `}
          </div>

          ${currentType === 'transfer' ? `
            <div class="form-group">
              <label class="form-label" for="tx-date">Data</label>
              <input type="date" id="tx-date" class="input" required value="${isEdit ? esc(tx.date) : DB.todayISO()}">
            </div>
          ` : ''}

          <div class="form-group">
            <label class="form-label" for="tx-note">Nota / Descrizione (opzionale)</label>
            <input type="text" id="tx-note" class="input" placeholder="Es. Caffè, Supermercato, Affitto..." value="${isEdit ? esc(tx.note || '') : ''}">
          </div>

          ${!isEdit && currentType !== 'transfer' ? `
            <label class="check-row">
              <input type="checkbox" id="tx-make-rec">
              <span>Salva anche come movimento ricorrente mensile</span>
            </label>
          ` : ''}

          <button type="submit" class="btn btn-primary">${isEdit ? 'Salva modifiche' : 'Registra movimento'}</button>
          ${isEdit ? '<button type="button" class="btn btn-danger" id="btn-delete-tx">Elimina movimento</button>' : ''}
        </form>
      `;
    };

    const bindForm = (container) => {
      const amountEl = container.querySelector('#tx-amount');
      if (!isEdit) setTimeout(() => amountEl && amountEl.focus(), 80);

      container.querySelectorAll('#tx-type-seg button').forEach((btn) => {
        btn.addEventListener('click', () => {
          const prevAmt = amountEl.value;
          const prevNote = container.querySelector('#tx-note')?.value || '';
          const prevDate = container.querySelector('#tx-date')?.value || DB.todayISO();
          currentType = btn.dataset.t;
          container.innerHTML = renderBody();
          container.querySelector('#tx-amount').value = prevAmt;
          container.querySelector('#tx-note').value = prevNote;
          container.querySelector('#tx-date').value = prevDate;
          bindForm(container);
        });
      });

      container.querySelectorAll('[data-add-amt]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const cur = parseAmount(amountEl.value) || 0;
          const next = cur + Number(chip.dataset.addAmt);
          amountEl.value = next.toFixed(2).replace('.', ',');
        });
      });

      container.querySelectorAll('[data-cat-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedCat = btn.dataset.catId;
          container.querySelectorAll('[data-cat-id]').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });

      const delBtn = container.querySelector('#btn-delete-tx');
      if (delBtn && isEdit) {
        delBtn.addEventListener('click', () => {
          const backupTx = { ...tx };
          state.transactions = state.transactions.filter((t) => t.id !== tx.id);
          persist();
          closeModal();
          render();
          showToast('Movimento eliminato', 'Annulla', () => {
            state.transactions.push(backupTx);
            persist();
            render();
          });
        });
      }

      container.querySelector('#tx-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const amount = parseAmount(amountEl.value);
        if (!amount || amount <= 0) {
          showToast('Inserisci un importo maggiore di 0');
          amountEl.focus();
          return;
        }
        const accountId = container.querySelector('#tx-account').value;
        const toAccountId = currentType === 'transfer' ? container.querySelector('#tx-to-account').value : undefined;
        if (currentType === 'transfer' && accountId === toAccountId) {
          showToast('Scegli due conti diversi per il giroconto');
          return;
        }
        const date = container.querySelector('#tx-date').value || DB.todayISO();
        const note = container.querySelector('#tx-note').value.trim();

        if (isEdit) {
          Object.assign(tx, {
            type: currentType,
            amount,
            categoryId: currentType === 'transfer' ? '' : selectedCat,
            accountId,
            toAccountId,
            date,
            note
          });
          showToast('Movimento aggiornato');
        } else {
          const newTx = {
            id: DB.uid('tx'),
            type: currentType,
            amount,
            categoryId: currentType === 'transfer' ? '' : selectedCat,
            accountId,
            toAccountId,
            date,
            note,
            createdAt: Date.now()
          };
          state.transactions.push(newTx);

          const makeRec = container.querySelector('#tx-make-rec')?.checked;
          if (makeRec && currentType !== 'transfer') {
            const day = Math.min(28, Number(date.slice(8, 10)) || 1);
            const cat = getCategory(selectedCat);
            state.recurring.push({
              id: DB.uid('rec'),
              name: note || cat.name,
              type: currentType,
              amount,
              categoryId: selectedCat,
              accountId,
              dayOfMonth: day,
              active: true,
              lastGeneratedMonth: date.slice(0, 7)
            });
          }
          showToast(currentType === 'income' ? 'Entrata registrata!' : currentType === 'transfer' ? 'Giroconto registrato!' : 'Spesa registrata!');
        }

        persist();
        closeModal();
        render();
      });
    };

    openModal(isEdit ? 'Modifica movimento' : 'Nuovo movimento', renderBody(), bindForm);
  }

  function parseAmount(raw) {
    if (!raw) return 0;
    const cleaned = String(raw).trim().replace(/\s+/g, '').replace(',', '.');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }

  // ---------- MODALS: BUDGETS, RECURRING, GOALS ----------
  function openGlobalBudgetModal() {
    openModal('Budget mensile totale', `
      <form id="global-budget-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="form-group">
          <label class="form-label" for="gb-amt">Limite massimo mensile (€)</label>
          <input type="text" inputmode="decimal" id="gb-amt" class="input" placeholder="Es. 1200" value="${state.settings.globalBudget || ''}">
          <span class="muted" style="font-size:12px;">Inserisci 0 per rimuovere il budget globale.</span>
        </div>
        <button type="submit" class="btn btn-primary">Salva budget</button>
      </form>
    `, (box) => {
      box.querySelector('#global-budget-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.settings.globalBudget = Math.max(0, parseAmount(box.querySelector('#gb-amt').value));
        persist();
        closeModal();
        render();
        showToast('Budget mensile aggiornato');
      });
    });
  }

  function openCategoryBudgetModal(preselectedCatId = null) {
    const expCats = state.categories.filter((c) => c.type === 'expense');
    const currentCat = preselectedCatId || expCats[0]?.id;
    const currentLimit = state.budgets[currentCat] || '';

    openModal('Budget di categoria', `
      <form id="cat-budget-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="form-group">
          <label class="form-label" for="cb-cat">Categoria</label>
          <select id="cb-cat" class="select">
            ${expCats.map((c) => `<option value="${esc(c.id)}" ${c.id === currentCat ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="cb-amt">Limite mensile (€)</label>
          <input type="text" inputmode="decimal" id="cb-amt" class="input" placeholder="Es. 250" value="${currentLimit}">
          <span class="muted" style="font-size:12px;">Inserisci 0 per rimuovere il budget da questa categoria.</span>
        </div>
        <button type="submit" class="btn btn-primary">Salva</button>
      </form>
    `, (box) => {
      const sel = box.querySelector('#cb-cat');
      const amtInput = box.querySelector('#cb-amt');
      sel.addEventListener('change', () => {
        amtInput.value = state.budgets[sel.value] || '';
      });
      box.querySelector('#cat-budget-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const catId = sel.value;
        const val = parseAmount(amtInput.value);
        if (val > 0) state.budgets[catId] = val;
        else delete state.budgets[catId];
        persist();
        closeModal();
        render();
        showToast('Budget di categoria salvato');
      });
    });
  }

  function openRecurringModal(rec = null) {
    const isEdit = Boolean(rec);
    let recType = isEdit ? rec.type : 'expense';

    const buildHtml = () => {
      const cats = state.categories.filter((c) => c.type === recType);
      return `
        <form id="rec-form" style="display:flex; flex-direction:column; gap:13px;">
          <div class="segmented" id="rec-type-seg">
            <button type="button" data-rt="expense" class="${recType === 'expense' ? 'active' : ''}">Uscita fissa</button>
            <button type="button" data-rt="income" class="${recType === 'income' ? 'active' : ''}">Entrata fissa</button>
          </div>
          <div class="form-group">
            <label class="form-label" for="rec-name">Nome</label>
            <input type="text" id="rec-name" class="input" required placeholder="Es. Affitto, Netflix, Stipendio" value="${isEdit ? esc(rec.name) : ''}">
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="rec-amt">Importo (€)</label>
              <input type="text" inputmode="decimal" id="rec-amt" class="input" required placeholder="0,00" value="${isEdit ? String(rec.amount).replace('.', ',') : ''}">
            </div>
            <div class="form-group">
              <label class="form-label" for="rec-day">Giorno (1-28)</label>
              <input type="number" id="rec-day" class="input" min="1" max="28" required value="${isEdit ? rec.dayOfMonth : Math.min(28, new Date().getDate())}">
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="rec-cat">Categoria</label>
              <select id="rec-cat" class="select">
                ${cats.map((c) => `<option value="${esc(c.id)}" ${isEdit && rec.categoryId === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="rec-acc">Conto</label>
              <select id="rec-acc" class="select">
                ${state.accounts.map((a) => `<option value="${esc(a.id)}" ${isEdit && rec.accountId === a.id ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Salva modifiche' : 'Aggiungi ricorrenza'}</button>
          ${isEdit ? '<button type="button" class="btn btn-danger" id="btn-del-rec">Elimina ricorrenza</button>' : ''}
        </form>
      `;
    };

    const bind = (box) => {
      box.querySelectorAll('#rec-type-seg button').forEach((b) => {
        b.addEventListener('click', () => {
          const prevName = box.querySelector('#rec-name').value;
          const prevAmt = box.querySelector('#rec-amt').value;
          recType = b.dataset.rt;
          box.innerHTML = buildHtml();
          box.querySelector('#rec-name').value = prevName;
          box.querySelector('#rec-amt').value = prevAmt;
          bind(box);
        });
      });

      const delBtn = box.querySelector('#btn-del-rec');
      if (delBtn && isEdit) {
        delBtn.addEventListener('click', () => {
          state.recurring = state.recurring.filter((r) => r.id !== rec.id);
          persist();
          closeModal();
          render();
          showToast('Ricorrenza eliminata');
        });
      }

      box.querySelector('#rec-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = box.querySelector('#rec-name').value.trim();
        const amount = parseAmount(box.querySelector('#rec-amt').value);
        const dayOfMonth = Math.max(1, Math.min(28, Number(box.querySelector('#rec-day').value) || 1));
        const categoryId = box.querySelector('#rec-cat').value;
        const accountId = box.querySelector('#rec-acc').value;
        if (!name || amount <= 0) {
          showToast('Compila nome e importo valido');
          return;
        }
        if (isEdit) {
          Object.assign(rec, { name, type: recType, amount, dayOfMonth, categoryId, accountId });
        } else {
          state.recurring.push({
            id: DB.uid('rec'),
            name,
            type: recType,
            amount,
            dayOfMonth,
            categoryId,
            accountId,
            active: true,
            lastGeneratedMonth: null
          });
        }
        persist();
        closeModal();
        render();
        showToast('Ricorrenza salvata');
      });
    };

    openModal(isEdit ? 'Modifica ricorrenza' : 'Nuova ricorrenza', buildHtml(), bind);
  }

  function generateSingleRecurring(rec) {
    const curYM = DB.currentMonthISO();
    const date = `${curYM}-${String(rec.dayOfMonth).padStart(2, '0')}`;
    state.transactions.push({
      id: DB.uid('tx'),
      type: rec.type,
      amount: Number(rec.amount),
      categoryId: rec.categoryId,
      accountId: rec.accountId,
      date,
      note: rec.name,
      recurringId: rec.id,
      createdAt: Date.now()
    });
    rec.lastGeneratedMonth = curYM;
    persist();
    render();
    showToast(`"${rec.name}" registrato nei movimenti!`);
  }

  function applyPendingRecurring() {
    const pending = DB.getPendingRecurring(state);
    if (!pending.length) return;
    const curYM = DB.currentMonthISO();
    for (const rec of pending) {
      const date = `${curYM}-${String(rec.dayOfMonth).padStart(2, '0')}`;
      state.transactions.push({
        id: DB.uid('tx'),
        type: rec.type,
        amount: Number(rec.amount),
        categoryId: rec.categoryId,
        accountId: rec.accountId,
        date,
        note: rec.name,
        recurringId: rec.id,
        createdAt: Date.now()
      });
      rec.lastGeneratedMonth = curYM;
    }
    persist();
    render();
    showToast(`${pending.length} moviment${pending.length === 1 ? 'o ricorrente registrato' : 'i ricorrenti registrati'}!`);
  }

  function openGoalModal(goal = null) {
    const isEdit = Boolean(goal);
    const icons = ['🛡️', '✈️', '🏠', '🚗', '💻', '🎓', '💍', '🎯', '🐷', '📈'];
    let pickedIcon = isEdit ? (goal.icon || '🎯') : '🎯';

    openModal(isEdit ? 'Modifica obiettivo' : 'Nuovo obiettivo', `
      <form id="goal-form" style="display:flex; flex-direction:column; gap:13px;">
        <div class="form-group">
          <label class="form-label">Icona</label>
          <div class="chips-row" id="goal-icons">
            ${icons.map((ic) => `<button type="button" class="chip ${ic === pickedIcon ? 'active' : ''}" data-gi="${ic}" style="font-size:18px; padding:6px 11px;">${ic}</button>`).join('')}
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="g-name">Nome obiettivo</label>
          <input type="text" id="g-name" class="input" required placeholder="Es. Fondo Emergenze, Viaggio" value="${isEdit ? esc(goal.name) : ''}">
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="g-target">Target (€)</label>
            <input type="text" inputmode="decimal" id="g-target" class="input" required placeholder="1500" value="${isEdit ? String(goal.target).replace('.', ',') : ''}">
          </div>
          <div class="form-group">
            <label class="form-label" for="g-saved">Già messi da parte (€)</label>
            <input type="text" inputmode="decimal" id="g-saved" class="input" placeholder="0" value="${isEdit ? String(goal.saved).replace('.', ',') : '0'}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="g-deadline">Scadenza (opzionale)</label>
          <input type="date" id="g-deadline" class="input" value="${isEdit ? esc(goal.deadline || '') : ''}">
        </div>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Salva modifiche' : 'Crea obiettivo'}</button>
        ${isEdit ? '<button type="button" class="btn btn-danger" id="btn-del-goal">Elimina obiettivo</button>' : ''}
      </form>
    `, (box) => {
      box.querySelectorAll('[data-gi]').forEach((b) => {
        b.addEventListener('click', () => {
          pickedIcon = b.dataset.gi;
          box.querySelectorAll('[data-gi]').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
        });
      });

      const delBtn = box.querySelector('#btn-del-goal');
      if (delBtn && isEdit) {
        delBtn.addEventListener('click', () => {
          state.goals = state.goals.filter((g) => g.id !== goal.id);
          persist();
          closeModal();
          render();
          showToast('Obiettivo eliminato');
        });
      }

      box.querySelector('#goal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = box.querySelector('#g-name').value.trim();
        const target = parseAmount(box.querySelector('#g-target').value);
        const saved = Math.max(0, parseAmount(box.querySelector('#g-saved').value));
        const deadline = box.querySelector('#g-deadline').value;
        if (!name || target <= 0) {
          showToast('Inserisci nome e target valido');
          return;
        }
        if (isEdit) {
          Object.assign(goal, { name, icon: pickedIcon, target, saved, deadline });
        } else {
          state.goals.push({
            id: DB.uid('goal'),
            name,
            icon: pickedIcon,
            target,
            saved,
            deadline,
            color: '#0D9488'
          });
        }
        persist();
        closeModal();
        render();
        showToast('Obiettivo salvato');
      });
    });
  }

  function openDepositGoalModal(goal) {
    openModal(`Versa in "${goal.name}"`, `
      <form id="dep-goal-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="form-group">
          <label class="form-label" for="dg-amt">Importo da aggiungere (€)</label>
          <input type="text" inputmode="decimal" id="dg-amt" class="input" required placeholder="50,00">
        </div>
        <div class="quick-amounts">
          <button type="button" class="quick-amt-chip" data-dg-q="20">+20 €</button>
          <button type="button" class="quick-amt-chip" data-dg-q="50">+50 €</button>
          <button type="button" class="quick-amt-chip" data-dg-q="100">+100 €</button>
          <button type="button" class="quick-amt-chip" data-dg-q="200">+200 €</button>
        </div>
        <button type="submit" class="btn btn-primary">Aggiungi al salvadanaio</button>
      </form>
    `, (box) => {
      const inp = box.querySelector('#dg-amt');
      box.querySelectorAll('[data-dg-q]').forEach((b) => {
        b.addEventListener('click', () => {
          const v = (parseAmount(inp.value) || 0) + Number(b.dataset.dgQ);
          inp.value = v.toFixed(2).replace('.', ',');
        });
      });
      box.querySelector('#dep-goal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const add = parseAmount(inp.value);
        if (add <= 0) return;
        goal.saved = Math.round((Number(goal.saved || 0) + add) * 100) / 100;
        persist();
        closeModal();
        render();
        showToast(`+${formatMoney(add, { forceShow: true })} aggiunti a ${goal.name}!`);
      });
    });
  }

  // ---------- SETTINGS, ACCOUNTS, CATEGORIES, BACKUP ----------
  function openSettingsModal() {
    const hasPin = Boolean(state.settings.pinHash);
    const lastBackupLabel = state.settings.lastBackupAt
      ? new Date(state.settings.lastBackupAt).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'Mai effettuato';

    openModal('Impostazioni & Backup', `
      <div class="settings-group">
        <div class="settings-group-title">Personalizzazione</div>
        <button type="button" class="settings-item" id="set-accounts">
          <div class="settings-item-left">
            <span style="font-size:20px;">💳</span>
            <div>
              <div class="settings-item-title">Gestisci conti e saldi iniziali</div>
              <div class="settings-item-sub">${state.accounts.length} conti attivi</div>
            </div>
          </div>
          <span>›</span>
        </button>
        <button type="button" class="settings-item" id="set-categories">
          <div class="settings-item-left">
            <span style="font-size:20px;">🏷️</span>
            <div>
              <div class="settings-item-title">Gestisci categorie</div>
              <div class="settings-item-sub">${state.categories.length} categorie</div>
            </div>
          </div>
          <span>›</span>
        </button>
        <div class="settings-item">
          <div class="settings-item-left">
            <span style="font-size:20px;">🎨</span>
            <div>
              <div class="settings-item-title">Tema</div>
              <div class="settings-item-sub">Chiaro, Scuro o Automatico</div>
            </div>
          </div>
          <select id="set-theme" class="select-compact" style="width:auto;">
            <option value="auto" ${state.settings.theme === 'auto' ? 'selected' : ''}>Auto</option>
            <option value="light" ${state.settings.theme === 'light' ? 'selected' : ''}>Chiaro</option>
            <option value="dark" ${state.settings.theme === 'dark' ? 'selected' : ''}>Scuro</option>
          </select>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Sicurezza Locale</div>
        <button type="button" class="settings-item" id="set-pin">
          <div class="settings-item-left">
            <span style="font-size:20px;">🔒</span>
            <div>
              <div class="settings-item-title">${hasPin ? 'Disattiva PIN di blocco' : 'Imposta PIN a 4 cifre'}</div>
              <div class="settings-item-sub">${hasPin ? 'Blocco attivo all\'apertura' : 'Proteggi l\'accesso sul telefono'}</div>
            </div>
          </div>
          <span class="badge ${hasPin ? 'badge-ok' : 'badge-info'}">${hasPin ? 'Attivo' : 'Off'}</span>
        </button>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Dati & Backup (100% sul dispositivo)</div>
        <button type="button" class="settings-item" id="set-export-json">
          <div class="settings-item-left">
            <span style="font-size:20px;">💾</span>
            <div>
              <div class="settings-item-title">Esporta Backup completo (JSON)</div>
              <div class="settings-item-sub">Ultimo backup: ${esc(lastBackupLabel)}</div>
            </div>
          </div>
          <span>↓</span>
        </button>
        <button type="button" class="settings-item" id="set-import-json">
          <div class="settings-item-left">
            <span style="font-size:20px;">📂</span>
            <div>
              <div class="settings-item-title">Ripristina da Backup (JSON)</div>
              <div class="settings-item-sub">Carica un file salvato in precedenza</div>
            </div>
          </div>
          <span>↑</span>
        </button>
        <button type="button" class="settings-item" id="set-export-csv">
          <div class="settings-item-left">
            <span style="font-size:20px;">📊</span>
            <div>
              <div class="settings-item-title">Esporta movimenti in CSV (Excel)</div>
              <div class="settings-item-sub">${state.transactions.length} movimenti registrati</div>
            </div>
          </div>
          <span>↓</span>
        </button>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Installazione & Utilità</div>
        <button type="button" class="settings-item" id="set-install-guide">
          <div class="settings-item-left">
            <span style="font-size:20px;">📲</span>
            <div>
              <div class="settings-item-title">Come installare su iPhone / Android</div>
              <div class="settings-item-sub">Usala come app nativa offline</div>
            </div>
          </div>
          <span>›</span>
        </button>
        <button type="button" class="settings-item" id="set-demo">
          <div class="settings-item-left">
            <span style="font-size:20px;">🧪</span>
            <div>
              <div class="settings-item-title">Carica dati di esempio</div>
              <div class="settings-item-sub">Sostituisce i dati correnti con una demo</div>
            </div>
          </div>
          <span>›</span>
        </button>
        <button type="button" class="settings-item" id="set-reset" style="border-color:var(--expense-bg);">
          <div class="settings-item-left">
            <span style="font-size:20px;">🗑️</span>
            <div>
              <div class="settings-item-title text-expense">Cancella tutti i dati</div>
              <div class="settings-item-sub">Riparte da zero (fai prima un backup!)</div>
            </div>
          </div>
        </button>
      </div>
    `, (box) => {
      box.querySelector('#set-accounts').addEventListener('click', openAccountsManager);
      box.querySelector('#set-categories').addEventListener('click', openCategoriesManager);
      box.querySelector('#set-theme').addEventListener('change', (e) => {
        state.settings.theme = e.target.value;
        persist();
        applyTheme();
      });
      box.querySelector('#set-pin').addEventListener('click', () => {
        closeModal();
        if (state.settings.pinHash) startPinFlow('remove');
        else startPinFlow('setup-1');
      });
      box.querySelector('#set-export-json').addEventListener('click', () => {
        downloadJSONBackup();
        openSettingsModal();
      });
      box.querySelector('#set-import-json').addEventListener('click', () => {
        $importInput.value = '';
        $importInput.click();
      });
      box.querySelector('#set-export-csv').addEventListener('click', downloadCSVExport);
      box.querySelector('#set-install-guide').addEventListener('click', openInstallGuide);
      box.querySelector('#set-demo').addEventListener('click', () => {
        if (confirm('Caricare i dati di esempio? I dati attuali verranno sostituiti.')) {
          state = DB.buildSampleData();
          persist();
          closeModal();
          render();
          showToast('Dati di esempio caricati');
        }
      });
      box.querySelector('#set-reset').addEventListener('click', () => {
        if (confirm('Vuoi davvero cancellare TUTTI i dati salvati su questo dispositivo? Questa azione non è reversibile.')) {
          state = DB.createEmptyState();
          persist();
          applyTheme();
          syncPrivacyUI();
          closeModal();
          render();
          showToast('Tutti i dati sono stati azzerati');
        }
      });
    });
  }

  function openAccountsManager() {
    const listHtml = state.accounts.map((acc) => {
      const bal = DB.getAccountBalance(state, acc.id);
      return `
        <div class="settings-item">
          <div class="settings-item-left">
            <span style="font-size:21px;">${esc(acc.icon)}</span>
            <div>
              <div class="settings-item-title">${esc(acc.name)}</div>
              <div class="settings-item-sub num">Saldo attuale: ${formatMoney(bal)} (iniziale: ${formatMoney(acc.initialBalance)})</div>
            </div>
          </div>
          <button type="button" class="link-btn" data-edit-acc="${esc(acc.id)}">Modifica</button>
        </div>
      `;
    }).join('');

    openModal('I tuoi conti', `
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${listHtml}
      </div>
      <form id="add-acc-form" style="display:flex; flex-direction:column; gap:10px; padding-top:10px; border-top:1px solid var(--border);">
        <div class="form-label">Aggiungi un nuovo conto</div>
        <div class="form-row-2">
          <input type="text" id="new-acc-name" class="input" placeholder="Es. Revolut, Satispay" required>
          <input type="text" inputmode="decimal" id="new-acc-init" class="input" placeholder="Saldo iniziale €">
        </div>
        <button type="submit" class="btn btn-primary">+ Aggiungi conto</button>
      </form>
    `, (box) => {
      box.querySelectorAll('[data-edit-acc]').forEach((b) => {
        b.addEventListener('click', () => {
          const acc = state.accounts.find((a) => a.id === b.dataset.editAcc);
          if (!acc) return;
          openEditSingleAccount(acc);
        });
      });

      box.querySelector('#add-acc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = box.querySelector('#new-acc-name').value.trim();
        const init = parseAmount(box.querySelector('#new-acc-init').value);
        if (!name) return;
        state.accounts.push({
          id: DB.uid('acc'),
          name,
          icon: '💳',
          color: '#0D9488',
          initialBalance: init
        });
        persist();
        render();
        openAccountsManager();
        showToast(`Conto "${name}" aggiunto`);
      });
    });
  }

  function openEditSingleAccount(acc) {
    openModal(`Modifica ${acc.name}`, `
      <form id="edit-acc-form" style="display:flex; flex-direction:column; gap:12px;">
        <div class="form-group">
          <label class="form-label" for="ea-name">Nome conto</label>
          <input type="text" id="ea-name" class="input" required value="${esc(acc.name)}">
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="ea-icon">Icona (emoji)</label>
            <input type="text" id="ea-icon" class="input" maxlength="4" value="${esc(acc.icon)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="ea-init">Saldo iniziale (€)</label>
            <input type="text" inputmode="decimal" id="ea-init" class="input" value="${String(acc.initialBalance || 0).replace('.', ',')}">
          </div>
        </div>
        <button type="submit" class="btn btn-primary">Salva</button>
        ${state.accounts.length > 1 ? '<button type="button" class="btn btn-danger" id="btn-del-acc">Elimina conto</button>' : ''}
      </form>
    `, (box) => {
      box.querySelector('#edit-acc-form').addEventListener('submit', (e) => {
        e.preventDefault();
        acc.name = box.querySelector('#ea-name').value.trim() || acc.name;
        acc.icon = box.querySelector('#ea-icon').value.trim() || '💳';
        acc.initialBalance = parseAmount(box.querySelector('#ea-init').value);
        persist();
        render();
        openAccountsManager();
        showToast('Conto aggiornato');
      });
      const del = box.querySelector('#btn-del-acc');
      if (del) {
        del.addEventListener('click', () => {
          if (confirm(`Eliminare il conto "${acc.name}"?`)) {
            state.accounts = state.accounts.filter((a) => a.id !== acc.id);
            persist();
            render();
            openAccountsManager();
            showToast('Conto eliminato');
          }
        });
      }
    });
  }

  function openCategoriesManager() {
    const colors = ['#0D9488', '#10B981', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#F59E0B', '#F97316', '#EF4444', '#64748B'];
    const listHtml = state.categories.map((c) => `
      <div class="settings-item" style="padding:10px 12px;">
        <div class="settings-item-left">
          <span style="font-size:19px;">${esc(c.icon)}</span>
          <div>
            <div class="settings-item-title">${esc(c.name)}</div>
            <div class="settings-item-sub">${c.type === 'income' ? 'Entrata' : 'Uscita'}</div>
          </div>
        </div>
        <button type="button" class="link-btn text-expense" data-del-cat="${esc(c.id)}">Rimuovi</button>
      </div>
    `).join('');

    openModal('Categorie', `
      <form id="add-cat-form" style="display:flex; flex-direction:column; gap:10px; padding-bottom:12px; border-bottom:1px solid var(--border);">
        <div class="form-label">Nuova categoria</div>
        <div class="form-row-2">
          <input type="text" id="nc-name" class="input" placeholder="Es. Animali, Sport" required>
          <select id="nc-type" class="select">
            <option value="expense">Uscita</option>
            <option value="income">Entrata</option>
          </select>
        </div>
        <div class="form-row-2">
          <input type="text" id="nc-icon" class="input" placeholder="Emoji (es. 🐶)" value="🏷️" maxlength="4">
          <select id="nc-color" class="select">
            ${colors.map((col, idx) => `<option value="${col}">Colore ${idx + 1}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-primary">+ Aggiungi categoria</button>
      </form>
      <div style="display:flex; flex-direction:column; gap:7px;">
        ${listHtml}
      </div>
    `, (box) => {
      box.querySelector('#add-cat-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = box.querySelector('#nc-name').value.trim();
        if (!name) return;
        state.categories.push({
          id: DB.uid('cat'),
          name,
          type: box.querySelector('#nc-type').value,
          icon: box.querySelector('#nc-icon').value.trim() || '🏷️',
          color: box.querySelector('#nc-color').value
        });
        persist();
        openCategoriesManager();
        showToast(`Categoria "${name}" creata`);
      });

      box.querySelectorAll('[data-del-cat]').forEach((b) => {
        b.addEventListener('click', () => {
          const cat = state.categories.find((c) => c.id === b.dataset.delCat);
          if (!cat) return;
          const sameTypeCount = state.categories.filter((c) => c.type === cat.type).length;
          if (sameTypeCount <= 1) {
            showToast('Deve restare almeno una categoria per questo tipo');
            return;
          }
          state.categories = state.categories.filter((c) => c.id !== cat.id);
          persist();
          openCategoriesManager();
          showToast('Categoria rimossa');
        });
      });
    });
  }

  function openInstallGuide() {
    openModal('Installa sul telefono', `
      <div class="card" style="background:var(--bg);">
        <h3 style="margin:0 0 6px; font-size:15px;">🍎 Su iPhone (Safari)</h3>
        <ol style="margin:0; padding-left:18px; font-size:13.5px; color:var(--text-secondary); display:flex; flex-direction:column; gap:5px;">
          <li>Apri l'indirizzo dell'app in <strong>Safari</strong>.</li>
          <li>Tocca il pulsante <strong>Condividi</strong> (quadrato con freccia verso l'alto).</li>
          <li>Scorri e seleziona <strong>"Aggiungi alla schermata Home"</strong>.</li>
          <li>Conferma con <strong>Aggiungi</strong>: apparirà come un'app nativa!</li>
        </ol>
      </div>
      <div class="card" style="background:var(--bg);">
        <h3 style="margin:0 0 6px; font-size:15px;">🤖 Su Android (Chrome)</h3>
        <ol style="margin:0; padding-left:18px; font-size:13.5px; color:var(--text-secondary); display:flex; flex-direction:column; gap:5px;">
          <li>Apri l'app in <strong>Chrome</strong>.</li>
          <li>Tocca il menu <strong>⋮</strong> in alto a destra.</li>
          <li>Tocca <strong>"Installa app"</strong> o <strong>"Aggiungi a schermata Home"</strong>.</li>
        </ol>
      </div>
      <p class="muted" style="font-size:12.5px; margin:0;">
        💡 <strong>Ricorda:</strong> tutti i dati vivono solo sul tuo telefono. Usa ogni tanto <em>Esporta Backup (JSON)</em> nelle Impostazioni per tenere una copia di sicurezza su iCloud/Drive.
      </p>
    `);
  }

  // ---------- Export & Import ----------
  function triggerDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadJSONBackup() {
    state.settings.lastBackupAt = Date.now();
    persist();
    const json = DB.exportJSON(state);
    triggerDownload(`borsellino-backup-${DB.todayISO()}.json`, json, 'application/json');
    showToast('Backup JSON scaricato!');
    render();
  }

  function downloadCSVExport() {
    const csv = DB.exportCSV(state);
    triggerDownload(`borsellino-movimenti-${DB.todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('File CSV scaricato!');
  }

  $importInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = DB.parseImportedJSON(reader.result);
        if (!confirm(`Ripristinare ${imported.transactions.length} movimenti dal backup? I dati attuali verranno sostituiti.`)) {
          return;
        }
        state = imported;
        persist();
        applyTheme();
        syncPrivacyUI();
        closeModal();
        render();
        showToast('Backup ripristinato con successo!');
      } catch (err) {
        showToast(err.message || 'Errore nel file di backup');
      }
    };
    reader.readAsText(file);
  });

  // ---------- PIN Lock Flow ----------
  function updatePinDots() {
    const spans = $pinDots.querySelectorAll('span');
    spans.forEach((s, i) => s.classList.toggle('filled', i < ui.pinBuffer.length));
  }

  function startPinFlow(mode) {
    ui.pinMode = mode;
    ui.pinBuffer = '';
    ui.pinTemp = '';
    $pinError.textContent = '';
    updatePinDots();

    if (mode === 'unlock') {
      $pinTitle.textContent = 'Sblocca Borsellino';
      $pinSubtitle.textContent = 'Inserisci il tuo PIN a 4 cifre';
      $pinCancel.classList.add('hidden');
    } else if (mode === 'setup-1') {
      $pinTitle.textContent = 'Scegli un PIN';
      $pinSubtitle.textContent = 'Inserisci 4 cifre per proteggere l\'app';
      $pinCancel.classList.remove('hidden');
    } else if (mode === 'setup-2') {
      $pinTitle.textContent = 'Conferma il PIN';
      $pinSubtitle.textContent = 'Ripeti le 4 cifre appena scelte';
      $pinCancel.classList.remove('hidden');
    } else if (mode === 'remove') {
      $pinTitle.textContent = 'Disattiva PIN';
      $pinSubtitle.textContent = 'Inserisci il PIN attuale per rimuoverlo';
      $pinCancel.classList.remove('hidden');
    }

    $pinOverlay.classList.remove('hidden');
  }

  function closePinOverlay() {
    $pinOverlay.classList.add('hidden');
    ui.pinMode = null;
    ui.pinBuffer = '';
    ui.pinTemp = '';
  }

  document.getElementById('pin-pad').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-key]');
    if (!btn) return;
    const key = btn.dataset.key;

    if (key === 'cancel') {
      closePinOverlay();
      return;
    }
    if (key === 'del') {
      ui.pinBuffer = ui.pinBuffer.slice(0, -1);
      $pinError.textContent = '';
      updatePinDots();
      return;
    }
    if (ui.pinBuffer.length >= 4) return;
    ui.pinBuffer += key;
    updatePinDots();

    if (ui.pinBuffer.length === 4) {
      const entered = ui.pinBuffer;
      if (ui.pinMode === 'unlock') {
        const hashed = await DB.hashPin(entered);
        if (hashed === state.settings.pinHash) {
          ui.unlocked = true;
          closePinOverlay();
        } else {
          $pinError.textContent = 'PIN errato. Riprova.';
          ui.pinBuffer = '';
          updatePinDots();
        }
      } else if (ui.pinMode === 'setup-1') {
        ui.pinTemp = entered;
        startPinFlow('setup-2');
      } else if (ui.pinMode === 'setup-2') {
        if (entered === ui.pinTemp) {
          state.settings.pinHash = await DB.hashPin(entered);
          persist();
          closePinOverlay();
          showToast('PIN attivato con successo!');
        } else {
          $pinError.textContent = 'I due PIN non coincidono.';
          ui.pinBuffer = '';
          updatePinDots();
        }
      } else if (ui.pinMode === 'remove') {
        const hashed = await DB.hashPin(entered);
        if (hashed === state.settings.pinHash) {
          state.settings.pinHash = null;
          persist();
          closePinOverlay();
          showToast('PIN disattivato');
        } else {
          $pinError.textContent = 'PIN errato.';
          ui.pinBuffer = '';
          updatePinDots();
        }
      }
    }
  });

  // ---------- Global Events & Init ----------
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.tab = btn.dataset.tab;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.getElementById('btn-quick-add').addEventListener('click', () => {
    openTransactionModal({ defaultType: 'expense' });
  });

  $btnPrivacy.addEventListener('click', () => {
    state.settings.privacyMode = !state.settings.privacyMode;
    persist();
    syncPrivacyUI();
    render();
  });

  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);

  window.addEventListener('online', updateOnlineBadge);
  window.addEventListener('offline', updateOnlineBadge);

  // Register Service Worker for offline PWA capability
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker non registrato:', err);
      });
    });
  }

  // Boot
  applyTheme();
  syncPrivacyUI();
  updateOnlineBadge();
  render();

  if (state.settings.pinHash && !ui.unlocked) {
    startPinFlow('unlock');
  }

  // Handle PWA Home Screen shortcuts (?action=add-expense | ?action=add-income)
  const params = new URLSearchParams(window.location.search);
  const shortcutAction = params.get('action');
  if (shortcutAction === 'add-expense' || shortcutAction === 'add-income') {
    const type = shortcutAction === 'add-income' ? 'income' : 'expense';
    setTimeout(() => {
      if (!state.settings.pinHash || ui.unlocked) {
        openTransactionModal({ defaultType: type });
      }
    }, 150);
  }
})();
