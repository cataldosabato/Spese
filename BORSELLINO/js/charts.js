/* ============================================================
   Borsellino — Zero-Dependency Lightweight SVG Charts
   ============================================================ */
(function () {
  function renderDonut(items, total, formatMoney, privacyMode) {
    if (!items.length || total <= 0) {
      return `
        <div class="empty-state" style="width:100%; border-style:solid;">
          <div class="empty-state-icon">📊</div>
          <h3>Nessuna spesa nel periodo</h3>
          <p>Aggiungi una spesa per vedere la ripartizione per categoria.</p>
        </div>
      `;
    }

    const size = 210;
    const stroke = 28;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    let offset = 0;

    const segments = items.map((item) => {
      const pct = item.amount / total;
      const dash = Math.max(pct * c - 2, 0.5);
      const seg = `
        <circle
          cx="${size / 2}" cy="${size / 2}" r="${r}"
          fill="none"
          stroke="${item.color}"
          stroke-width="${stroke}"
          stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})"
        >
          <title>${item.name}: ${Math.round(pct * 100)}%</title>
        </circle>
      `;
      offset += pct * c;
      return seg;
    }).join('');

    const totalText = privacyMode ? '••••' : formatMoney(total);

    return `
      <svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Grafico spese per categoria">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-alt)" stroke-width="${stroke}" />
        ${segments}
        <text x="${size / 2}" y="${size / 2 - 7}" text-anchor="middle" fill="var(--text-muted)" font-size="11.5" font-weight="600">Totale uscite</text>
        <text x="${size / 2}" y="${size / 2 + 15}" text-anchor="middle" fill="var(--text)" font-size="19" font-weight="800" class="num">${totalText}</text>
      </svg>
    `;
  }

  function renderBarTrend(series, formatCompact, privacyMode) {
    if (!series.length) return '';
    const maxVal = Math.max(
      10,
      ...series.map((s) => Math.max(s.income, s.expense))
    );

    const h = 178;
    const padTop = 18;
    const padBottom = 28;
    const plotH = h - padTop - padBottom;
    const colW = series.length > 6 ? 38 : 54;
    const w = Math.max(320, series.length * colW + 16);

    const gridLines = [0, 0.5, 1].map((frac) => {
      const y = padTop + plotH * (1 - frac);
      const val = privacyMode ? '••' : formatCompact(maxVal * frac);
      return `
        <line x1="8" y1="${y.toFixed(1)}" x2="${w - 8}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${frac === 0 ? 'none' : '3 3'}" />
        ${frac > 0 ? `<text x="10" y="${(y - 4).toFixed(1)}" fill="var(--text-muted)" font-size="9.5" font-weight="600">${val}</text>` : ''}
      `;
    }).join('');

    const barW = series.length > 6 ? 11 : 15;
    const gap = 3;

    const bars = series.map((s, idx) => {
      const cx = 14 + idx * colW + colW / 2;
      const incH = Math.max(s.income > 0 ? 3 : 0, (s.income / maxVal) * plotH);
      const expH = Math.max(s.expense > 0 ? 3 : 0, (s.expense / maxVal) * plotH);
      const incY = padTop + plotH - incH;
      const expY = padTop + plotH - expH;

      return `
        <g>
          <rect x="${(cx - barW - gap / 2).toFixed(1)}" y="${incY.toFixed(1)}" width="${barW}" height="${incH.toFixed(1)}" rx="4" fill="var(--income)">
            <title>${s.label} — Entrate: ${privacyMode ? '••••' : s.income.toFixed(2) + ' €'}</title>
          </rect>
          <rect x="${(cx + gap / 2).toFixed(1)}" y="${expY.toFixed(1)}" width="${barW}" height="${expH.toFixed(1)}" rx="4" fill="var(--expense)">
            <title>${s.label} — Uscite: ${privacyMode ? '••••' : s.expense.toFixed(2) + ' €'}</title>
          </rect>
          <text x="${cx.toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="${s.active ? 'var(--accent)' : 'var(--text-muted)'}" font-size="11" font-weight="${s.active ? '800' : '600'}">${s.label}</text>
        </g>
      `;
    }).join('');

    return `
      <div class="chart-scroll">
        <svg viewBox="0 0 ${w} ${h}" style="width:100%; min-width:${Math.min(w, 300)}px; height:auto; display:block;" role="img" aria-label="Andamento entrate e uscite">
          ${gridLines}
          ${bars}
        </svg>
      </div>
      <div style="display:flex; justify-content:center; gap:16px; margin-top:8px; font-size:12px; font-weight:600; color:var(--text-secondary);">
        <span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:10px; height:10px; border-radius:3px; background:var(--income); display:inline-block;"></span> Entrate</span>
        <span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:10px; height:10px; border-radius:3px; background:var(--expense); display:inline-block;"></span> Uscite</span>
      </div>
    `;
  }

  function renderDailySparkbars(days, privacyMode) {
    if (!days.length) return '';
    const maxVal = Math.max(10, ...days.map((d) => d.expense));
    const w = 340;
    const h = 104;
    const padTop = 10;
    const padBottom = 22;
    const plotH = h - padTop - padBottom;
    const slotW = (w - 12) / days.length;
    const barW = Math.max(4, slotW - 3);

    const bars = days.map((d, i) => {
      const x = 6 + i * slotW + (slotW - barW) / 2;
      const bh = d.expense > 0 ? Math.max(3, (d.expense / maxVal) * plotH) : 2;
      const y = padTop + plotH - bh;
      const fill = d.expense === 0
        ? 'var(--surface-alt)'
        : (d.isPeak ? 'var(--expense)' : 'var(--accent)');
      const showLabel = d.day === 1 || d.day % 5 === 0 || d.day === days.length;

      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${fill}">
            <title>Giorno ${d.day}: ${privacyMode ? '••••' : d.expense.toFixed(2) + ' €'}</title>
          </rect>
          ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="9.5" font-weight="600">${d.day}</text>` : ''}
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%; height:auto; display:block;" role="img" aria-label="Spese giornaliere del mese">
        <line x1="6" y1="${padTop + plotH}" x2="${w - 6}" y2="${padTop + plotH}" stroke="var(--border)" />
        ${bars}
      </svg>
    `;
  }

  window.BorsellinoCharts = {
    renderDonut,
    renderBarTrend,
    renderDailySparkbars
  };
})();
