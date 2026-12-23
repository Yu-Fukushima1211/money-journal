const $ = (id) => document.getElementById(id);
const storeKey = 'money-journal-data-v1';
const categories = {
  expense: [['食費','🍚'],['日用品','🧺'],['交通','🚃'],['趣味','🎨'],['交際','☕'],['固定費','🏠'],['医療','💊'],['その他','⋯']],
  income: [['給与','💼'],['副収入','✨'],['おこづかい','🎁'],['その他','⋯']]
};
let filter = 'all';
let selectedType = 'expense';
let assetRange = 'all';
let analysisMonth = '';

function dateValue(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date - offset).toISOString().slice(0, 10);
}
function monthValue(date = new Date()) { return dateValue(date).slice(0, 7); }
function amountOf(value) { const amount = Number(value); return Number.isFinite(amount) ? amount : 0; }

function initialData() {
  return {
    transactions: [],
    goals: [],
    goal: { name: '貯金目標', target: 0, saved: 0, deadline: '' },
    budget: 0,
    budgets: {},
    assets: { total: 0, asOf: '', startDate: '' },
    categories: { expense: [], income: [] },
    theme: 'blue',
    appearance: 'auto',
    lastBackupAt: 0
  };
}

function goalPurpose(goal) {
  if (goal.type === 'restore' || goal.purpose === 'restore') return 'restore';
  return goal.purpose === 'spend' ? 'spend' : 'keep';
}

function normalizeGoal(g) {
  const rawType = g.type === 'purchase' ? 'save' : (g.type || 'save');
  const purpose = rawType === 'restore' ? 'restore' : (g.purpose === 'spend' || g.type === 'purchase' ? 'spend' : 'keep');
  const fundingMode = purpose === 'restore'
    ? (g.fundingMode === 'fixed' ? 'fixed' : 'surplus')
    : (['lump', 'fixed', 'surplus'].includes(g.fundingMode) ? g.fundingMode : 'surplus');
  const initialAmount = Math.max(0, amountOf(g.initialAmount));
  const target = fundingMode === 'lump'
    ? Math.max(initialAmount, amountOf(g.target))
    : Math.max(0, amountOf(g.target));
  return {
    ...g,
    type: purpose === 'restore' ? 'restore' : 'save',
    purpose,
    fundingMode,
    monthlyAmount: Math.max(0, amountOf(g.monthlyAmount)),
    fixedPolicy: g.fixedPolicy === 'always' ? 'always' : 'surplus_only',
    target,
    initialAmount: fundingMode === 'lump' ? target : initialAmount,
    priority: g.priority || 'normal'
  };
}

function normalizeData(saved) {
  const initial = initialData();
  if (!saved || typeof saved !== 'object') return initial;
  const raw = Array.isArray(saved.goals)
    ? saved.goals
    : (saved.goal?.target
      ? [{ id: 'legacy-goal', type: 'save', purpose: 'keep', name: saved.goal.name || '貯金目標', target: saved.goal.target, startDate: dateValue(), deadline: saved.goal.deadline || '' }]
      : []);
  const goals = raw.map(normalizeGoal);
  const budgets = saved.budgets && typeof saved.budgets === 'object' ? { ...saved.budgets } : {};
  const legacyBudget = amountOf(saved.budget);
  if (legacyBudget > 0 && Object.keys(budgets).length === 0) {
    budgets[monthValue()] = legacyBudget;
  }
  return {
    ...initial,
    ...saved,
    transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
    goals,
    budget: legacyBudget,
    budgets,
    assets: { ...initial.assets, ...(saved.assets || {}) },
    categories: {
      expense: Array.isArray(saved.categories?.expense) ? saved.categories.expense : [],
      income: Array.isArray(saved.categories?.income) ? saved.categories.income : []
    },
    theme: saved.theme || initial.theme,
    appearance: ['auto', 'light', 'dark'].includes(saved.appearance) ? saved.appearance : 'auto',
    lastBackupAt: Number(saved.lastBackupAt) || 0
  };
}

function load() {
  try {
    return normalizeData(JSON.parse(localStorage.getItem(storeKey)));
  } catch {
    return initialData();
  }
}

let data = load();

function persist() { localStorage.setItem(storeKey, JSON.stringify(data)); }

const colorSchemeQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function resolvedAppearance() {
  const pref = data.appearance || 'auto';
  if (pref === 'light' || pref === 'dark') return pref;
  return colorSchemeQuery?.matches ? 'dark' : 'light';
}

function applyTheme() {
  document.body.dataset.theme = data.theme || 'blue';
  const resolved = resolvedAppearance();
  document.body.dataset.appearance = resolved;
  const meta = $('themeColorMeta');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0c0e13' : '#dfe5ef');
  document.querySelectorAll('.theme-choice').forEach(b => b.classList.toggle('active', b.dataset.themeChoice === document.body.dataset.theme));
  document.querySelectorAll('[data-appearance-choice]').forEach(b => b.classList.toggle('active', b.dataset.appearanceChoice === (data.appearance || 'auto')));
}

if (colorSchemeQuery) {
  colorSchemeQuery.addEventListener?.('change', () => {
    if ((data.appearance || 'auto') === 'auto') applyTheme();
  });
}

const themePicker = document.createElement('div');
themePicker.className = 'theme-picker';
themePicker.innerHTML = '<p>アクセントカラー</p><div class="theme-options"><button type="button" class="theme-choice" data-theme-choice="blue" aria-label="ブルー"></button><button type="button" class="theme-choice" data-theme-choice="indigo" aria-label="インディゴ"></button><button type="button" class="theme-choice" data-theme-choice="teal" aria-label="ティール"></button><button type="button" class="theme-choice" data-theme-choice="green" aria-label="グリーン"></button><button type="button" class="theme-choice" data-theme-choice="orange" aria-label="オレンジ"></button><button type="button" class="theme-choice" data-theme-choice="red" aria-label="レッド"></button><button type="button" class="theme-choice" data-theme-choice="pink" aria-label="ローズピンク"></button><button type="button" class="theme-choice" data-theme-choice="purple" aria-label="パープル"></button><button type="button" class="theme-choice" data-theme-choice="graphite" aria-label="グラファイト"></button></div>';
$('settingsDialog').querySelector('.settings-note').after(themePicker);
themePicker.onclick = e => {
  const choice = e.target.closest('.theme-choice');
  if (!choice) return;
  data.theme = choice.dataset.themeChoice;
  persist();
  applyTheme();
};
$('appearanceOptions')?.addEventListener('click', e => {
  const choice = e.target.closest('[data-appearance-choice]');
  if (!choice) return;
  data.appearance = choice.dataset.appearanceChoice;
  persist();
  applyTheme();
});
applyTheme();

document.querySelectorAll('.close').forEach(button => button.onclick = () => button.closest('dialog').close());

function yen(value) { return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY', maximumFractionDigits: 0 }).format(value); }
function currentMonth() { return $('monthInput').value || monthValue(); }
function formatMonth(month) { const [year, m] = month.split('-'); return `${year}年${Number(m)}月`; }
function allCategories(type) { return [...categories[type].map(([name]) => name), ...(data.categories[type] || [])]; }
function categoryOptions(type, selected = '') {
  const names = allCategories(type);
  if (selected && !names.includes(selected)) names.push(selected);
  $('category').innerHTML = names.map(name => `<option value="${escapeHtml(name)}" ${name === selected ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('') + '<option value="__new__">＋ 新しいカテゴリを追加</option>';
  toggleNewCategory();
}
const categoryIcons = {
  '食費': { color: '#f97316', svg: '<path d="M4 3v7a3 3 0 0 0 6 0V3"/><path d="M7 3v18"/><path d="M16 3v18"/><path d="M16 3c2.8 0 4 2.2 4 5.5S18.8 14 16 14"/>' },
  '日用品': { color: '#14b8a6', svg: '<path d="M6 8h12l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>' },
  '交通': { color: '#3b82f6', svg: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14"/><circle cx="8.5" cy="14" r="1" fill="currentColor"/><circle cx="15.5" cy="14" r="1" fill="currentColor"/><path d="m8 17-2 4M16 17l2 4"/>' },
  '趣味': { color: '#8b5cf6', svg: '<path d="M12 3l1.9 4.7L19 9.5l-4.2 3.1 1.3 5L12 14.8 7.9 17.6l1.3-5L5 9.5l5.1-1.8z"/>' },
  '交際': { color: '#ec4899', svg: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 5c0-1 .8-1.5.8-2.5M12 5c0-1 .8-1.5.8-2.5"/>' },
  '固定費': { color: '#6366f1', svg: '<path d="M3 10.5 12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 20z"/><path d="M9.5 21.5v-6.5h5v6.5"/>' },
  '医療': { color: '#ef4444', svg: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M9 5V3.5A1.5 1.5 0 0 1 10.5 2h3A1.5 1.5 0 0 1 15 3.5V5"/><path d="M12 9v7M8.5 12.5h7"/>' },
  '給与': { color: '#10b981', svg: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 5v2"/><path d="M3 12.5h18"/>' },
  '副収入': { color: '#06b6d4', svg: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>' },
  'おこづかい': { color: '#f59e0b', svg: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/><path d="M12 8H8.5a2 2 0 1 1 0-4C11 4 12 8 12 8zM12 8h3.5a2 2 0 1 0 0-4C13 4 12 8 12 8z"/>' },
  'その他': { color: '#64748b', svg: '<circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/>' }
};
const fallbackPalette = ['#0ea5e9', '#a855f7', '#f43f5e', '#10b981', '#eab308', '#6366f1', '#ec4899', '#14b8a6'];

function categoryMeta(category = '') {
  if (categoryIcons[category]) return categoryIcons[category];
  let hash = 0;
  for (let i = 0; i < category.length; i++) hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  const color = fallbackPalette[hash % fallbackPalette.length];
  return {
    color,
    svg: '<path d="M4 10V5a1 1 0 0 1 1-1h5l9.3 9.3a2 2 0 0 1 0 2.8l-3.2 3.2a2 2 0 0 1-2.8 0z"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/>'
  };
}

function categoryIconHtml(category, small = false, withDot = false) {
  const { color, svg } = categoryMeta(category);
  const cls = `category-icon${small ? ' sm' : ''}${withDot ? ' with-dot' : ''}`;
  return `<span class="${cls}" style="--cat-color:${color}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${svg}</svg></span>`;
}

function shortYen(value) {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100000000) return `${sign}¥${(abs / 100000000).toFixed(1).replace(/\.0$/, '')}億`;
  if (abs >= 10000) return `${sign}¥${(abs / 10000).toFixed(abs >= 100000 ? 0 : 1).replace(/\.0$/, '')}万`;
  return `${sign}¥${Math.round(abs).toLocaleString('ja-JP')}`;
}

function netOf(items) { return items.reduce((sum, t) => sum + (t.type === 'income' ? amountOf(t.amount) : -amountOf(t.amount)), 0); }

function budgetFor(month) {
  if (data.budgets && Object.prototype.hasOwnProperty.call(data.budgets, month)) {
    return Math.max(0, amountOf(data.budgets[month]));
  }
  return month >= monthValue() ? Math.max(0, amountOf(data.budget)) : 0;
}

const priorityLabels = { highest: '最優先', high: '高', normal: '通常', low: '低' };
const priorityOrder = { highest: 0, high: 1, normal: 2, low: 3 };
const purposeLabels = { spend: '使うため', keep: '残す貯金', restore: '赤字回復' };
const modeLabels = { lump: '一括確保', fixed: '毎月定額', surplus: '月の余りから' };

function monthStats(month, transactions = data.transactions) {
  const records = transactions.filter(t => String(t.date || '').startsWith(month));
  const income = records.filter(t => t.type === 'income').reduce((sum, t) => sum + amountOf(t.amount), 0);
  const expense = records.filter(t => t.type === 'expense').reduce((sum, t) => sum + amountOf(t.amount), 0);
  return { records, income, expense, balance: income - expense };
}

function monthsBetween(startMonth, endMonth) {
  if (!startMonth || !endMonth || startMonth > endMonth) return [];
  const [sy, sm] = startMonth.split('-').map(Number);
  const [ey, em] = endMonth.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];
  const result = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 1200) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    guard += 1;
  }
  return result;
}

function goalTarget(goal, transactions = data.transactions) {
  if (goal.fundingMode === 'lump') {
    return Math.max(0, amountOf(goal.initialAmount || goal.target));
  }
  const source = transactions.find(t => t.id === goal.sourceTransactionId);
  const sourceMonth = goal.sourceMonth || (source?.date || '').slice(0, 7);
  if (goal.type === 'restore' && sourceMonth && !goal.customTarget) {
    return Math.max(0, -monthStats(sourceMonth, transactions).balance);
  }
  return Math.max(0, amountOf(goal.target));
}

function goalSort(a, b) {
  return (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2)
    || String(a.startDate || '').localeCompare(String(b.startDate || ''))
    || String(a.deadline || '').localeCompare(String(b.deadline || ''));
}

function isGoalActiveInMonth(goal, month, transactions) {
  const startMonth = String(goal.startDate || '0000-01-01').slice(0, 7);
  if (month < startMonth) return false;
  if (goal.deadline && month > goal.deadline.slice(0, 7)) return false;
  if (goal.type === 'restore') {
    const source = transactions.find(t => t.id === goal.sourceTransactionId);
    const sourceMonth = goal.sourceMonth || (source?.date || '').slice(0, 7);
    if (sourceMonth && month <= sourceMonth) return false;
  }
  return true;
}

function goalAllocationMap(transactions = data.transactions, ignoredSpentTxId = null) {
  const goals = data.goals.filter(goal => !goal.spentTransactionId || (ignoredSpentTxId && goal.spentTransactionId === ignoredSpentTxId));
  const progress = new Map(goals.map(goal => [goal.id, Math.max(0, amountOf(goal.initialAmount))]));
  const ordered = [...goals].sort(goalSort);

  const monthSet = new Set(transactions.map(t => String(t.date || '').slice(0, 7)).filter(Boolean));
  const txLatest = [...monthSet].sort().at(-1) || '';
  const latestMonth = txLatest > monthValue() ? txLatest : monthValue();

  ordered.forEach(goal => {
    if (goal.fundingMode === 'fixed' && goal.fixedPolicy === 'always' && amountOf(goal.monthlyAmount) > 0) {
      const startMonth = String(goal.startDate || '').slice(0, 7) || latestMonth;
      const endLimit = goal.deadline ? (goal.deadline.slice(0, 7) < latestMonth ? goal.deadline.slice(0, 7) : latestMonth) : latestMonth;
      monthsBetween(startMonth, endLimit).forEach(m => monthSet.add(m));
    }
  });

  const months = [...monthSet].sort();
  months.forEach(month => {
    let remaining = Math.max(0, monthStats(month, transactions).balance);

    // 1. Fixed monthly (always): reserve regardless of monthly surplus, consuming surplus first if available
    ordered.forEach(goal => {
      if (goal.fundingMode !== 'fixed' || goal.fixedPolicy !== 'always') return;
      const monthly = Math.max(0, amountOf(goal.monthlyAmount));
      if (!monthly || !isGoalActiveInMonth(goal, month, transactions)) return;
      const target = goalTarget(goal, transactions);
      const current = progress.get(goal.id) || 0;
      const add = Math.min(monthly, Math.max(0, target - current));
      if (!add) return;
      progress.set(goal.id, current + add);
      remaining = Math.max(0, remaining - add);
    });

    if (!remaining) return;

    // 2. Fixed monthly (surplus_only): allocate up to monthlyAmount within remaining monthly surplus
    ordered.forEach(goal => {
      if (!remaining || goal.fundingMode !== 'fixed' || goal.fixedPolicy === 'always') return;
      const monthly = Math.max(0, amountOf(goal.monthlyAmount));
      if (!monthly || !isGoalActiveInMonth(goal, month, transactions)) return;
      const target = goalTarget(goal, transactions);
      const current = progress.get(goal.id) || 0;
      const add = Math.min(remaining, monthly, Math.max(0, target - current));
      if (!add) return;
      progress.set(goal.id, current + add);
      remaining -= add;
    });

    if (!remaining) return;

    // 3. Surplus auto allocation
    ordered.forEach(goal => {
      if (!remaining || goal.fundingMode !== 'surplus') return;
      if (!isGoalActiveInMonth(goal, month, transactions)) return;
      const target = goalTarget(goal, transactions);
      const current = progress.get(goal.id) || 0;
      const add = Math.min(remaining, Math.max(0, target - current));
      if (!add) return;
      progress.set(goal.id, current + add);
      remaining -= add;
    });
  });

  return progress;
}

function partialSpentFor(goalId, transactions = data.transactions) {
  return transactions
    .filter(t => t.type === 'expense' && t.goalId === goalId && t.goalAction === 'partial')
    .reduce((sum, t) => sum + amountOf(t.amount), 0);
}

function goalMetrics(goal, allocationMap = goalAllocationMap(), transactions = data.transactions) {
  const target = goalTarget(goal, transactions);
  if (goal.spentTransactionId) {
    return { target, gross: 0, partialSpent: 0, reserved: 0, ratio: 100 };
  }
  const gross = Math.min(target, allocationMap.get(goal.id) || 0);
  const partialSpent = partialSpentFor(goal.id, transactions);
  const reserved = Math.max(0, gross - partialSpent);
  const ratio = target ? Math.min(100, (goal.fundingMode === 'lump' ? reserved : gross) / target * 100) : 0;
  return { target, gross, partialSpent, reserved, ratio };
}

function goalReservedBefore(goal, transactions, ignoredSpentTxId = null) {
  const alloc = goalAllocationMap(transactions, ignoredSpentTxId);
  const target = goalTarget(goal, transactions);
  const gross = Math.min(target, alloc.get(goal.id) || 0);
  const partial = partialSpentFor(goal.id, transactions);
  return Math.max(0, gross - partial);
}

function unlinkGoalTransaction(txId) {
  if (!txId) return;
  data.goals.forEach(g => {
    if (g.spentTransactionId === txId) g.spentTransactionId = null;
  });
  data.goals = data.goals.filter(g => g.sourceTransactionId !== txId);
}

function modeDetailLabel(goal) {
  if (goal.fundingMode === 'lump') return '一括確保';
  if (goal.fundingMode === 'fixed') {
    const policy = goal.fixedPolicy === 'always' ? '先取り' : '黒字内';
    return `毎月${yen(goal.monthlyAmount)}（${policy}）`;
  }
  return '月の余りから';
}

function reserveSummary(allocationMap = goalAllocationMap()) {
  const activeSave = data.goals.filter(g => g.type === 'save' && !g.spentTransactionId);
  const spendItems = activeSave.filter(g => goalPurpose(g) === 'spend');
  const keepItems = activeSave.filter(g => goalPurpose(g) === 'keep');
  const spendTotal = spendItems.reduce((sum, g) => sum + goalMetrics(g, allocationMap).reserved, 0);
  const keepTotal = keepItems.reduce((sum, g) => sum + goalMetrics(g, allocationMap).reserved, 0);
  return { spendItems, keepItems, spendTotal, keepTotal, totalReserved: spendTotal + keepTotal };
}

function renderGoals() {
  const container = $('goalList');
  const allocation = goalAllocationMap();
  const goals = [...data.goals].sort((a, b) => (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2) || String(a.deadline || '').localeCompare(String(b.deadline || '')));

  const activeGoals = goals.filter(g => !g.spentTransactionId);
  const monthlySum = activeGoals
    .filter(g => g.fundingMode === 'fixed')
    .reduce((sum, g) => sum + Math.max(0, amountOf(g.monthlyAmount)), 0);
  const reservedSum = activeGoals
    .filter(g => g.type === 'save')
    .reduce((sum, g) => sum + goalMetrics(g, allocation).reserved, 0);

  const summaryStrip = $('goalsSummaryStrip');
  if (summaryStrip) {
    summaryStrip.hidden = goals.length === 0;
    $('goalsActiveCount').textContent = `${activeGoals.length}件`;
    $('goalsMonthlySum').textContent = yen(monthlySum);
    $('goalsReservedSum').textContent = yen(reservedSum);
  }

  container.innerHTML = goals.map(goal => {
    const { target, gross, partialSpent, reserved, ratio } = goalMetrics(goal, allocation);
    const purpose = goalPurpose(goal);
    const spent = !!goal.spentTransactionId;
    const status = spent
      ? '支出済み'
      : goal.type === 'restore'
        ? '回復中'
        : goal.fundingMode === 'lump'
          ? '確保中'
          : '積立中';
    const deadlineLabel = goal.deadline ? ` · ${goal.deadline.replaceAll('-', '/')}まで` : '';
    const amountLine = goal.fundingMode === 'lump'
      ? `${yen(reserved)} <small>/ 当初 ${yen(target)}${partialSpent ? ` · 使用済み ${yen(partialSpent)}` : ''}</small>`
      : `${yen(reserved)} <small>/ ${yen(target)}${partialSpent ? `（累計 ${yen(gross)} · 使用 ${yen(partialSpent)}）` : ''}</small>`;
    const showPriority = goal.fundingMode !== 'lump' && !spent;
    const showUse = goal.type === 'save' && !spent;
    const pctText = spent ? '完了' : `${Math.round(ratio)}%`;
    return `<article class="goal-item kind-${purpose}" data-goal-card="${goal.id}">
      <div class="goal-item-head">
        <div>
          <strong>${escapeHtml(goal.name)}</strong>
          <div class="goal-badges">
            <span class="goal-badge ${purpose}">${purposeLabels[purpose]}</span>
            <span class="goal-badge mode">${escapeHtml(modeDetailLabel(goal))}</span>
          </div>
        </div>
        <span class="goal-pct ${purpose}">${pctText}</span>
      </div>
      <div class="goal-submeta">
        <span>${status}${deadlineLabel}</span>
        <b>${amountLine}</b>
      </div>
      <div class="progress-track"><i style="width:${ratio}%"></i></div>
      <div class="goal-item-foot">
        <div class="goal-actions">
          ${showPriority ? `<button class="priority-button" data-goal-id="${goal.id}">優先度：${priorityLabels[goal.priority] || '通常'} ▾</button>` : ''}
        </div>
        <div class="goal-actions">
          ${showUse ? `<button class="goal-use-button" data-use-goal-id="${goal.id}">使う</button>` : ''}
          <button class="goal-edit-button" data-edit-goal-id="${goal.id}" aria-label="${escapeHtml(goal.name)}を編集">編集</button>
          <button class="goal-delete-button" data-delete-goal-id="${goal.id}" aria-label="${escapeHtml(goal.name)}を削除">削除</button>
        </div>
      </div>
    </article>`;
  }).join('');
  $('goalEmpty').hidden = data.goals.length > 0;
}

function renderReserves() {
  const stats = assetStats();
  const allocation = goalAllocationMap();
  const { spendItems, keepItems, spendTotal, keepTotal, totalReserved } = reserveSummary(allocation);

  if (stats) {
    const current = stats.current;
    const netRemaining = current - spendTotal;
    const freeAsset = current - totalReserved;
    $('reserveTotalAsset').textContent = yen(current);
    $('reserveTotalAssetNote').textContent = `${stats.a.asOf.replaceAll('-', '/')}時点基準`;
    $('reserveNetAsset').textContent = yen(netRemaining);

    const denom = Math.max(1, current, totalReserved);
    const spendPct = current > 0 ? Math.round(spendTotal / current * 100) : 0;
    const keepPct = current > 0 ? Math.round(keepTotal / current * 100) : 0;
    const freePct = current > 0 ? Math.round(freeAsset / current * 100) : 0;

    $('allocSpendBar').style.width = `${Math.max(0, spendTotal / denom * 100)}%`;
    $('allocKeepBar').style.width = `${Math.max(0, keepTotal / denom * 100)}%`;
    $('allocFreeBar').style.width = `${Math.max(0, Math.max(0, freeAsset) / denom * 100)}%`;

    $('allocSpendValue').textContent = yen(spendTotal);
    $('allocSpendPct').textContent = `資産の ${spendPct}%`;
    $('allocKeepValue').textContent = yen(keepTotal);
    $('allocKeepPct').textContent = `資産の ${keepPct}%`;
    $('allocFreeValue').textContent = yen(freeAsset);
    $('allocFreeValue').classList.toggle('negative', freeAsset < 0);
    $('allocFreePct').textContent = freeAsset < 0 ? '確保が超過中' : `資産の ${freePct}%`;

    const overAlert = $('allocationOverAlert');
    if (freeAsset < 0) {
      overAlert.hidden = false;
      overAlert.textContent = `確保額の合計が現在の資産を ${yen(-freeAsset)} 上回っています。確保額を見直すか、現在資産を更新してください。`;
    } else {
      overAlert.hidden = true;
    }
  } else {
    $('reserveTotalAsset').textContent = '未設定';
    $('reserveTotalAssetNote').textContent = '資産を設定すると自由なお金も計算されます';
    $('reserveNetAsset').textContent = '—';

    const denom = Math.max(1, totalReserved);
    $('allocSpendBar').style.width = totalReserved ? `${spendTotal / denom * 100}%` : '0%';
    $('allocKeepBar').style.width = totalReserved ? `${keepTotal / denom * 100}%` : '0%';
    $('allocFreeBar').style.width = '0%';

    $('allocSpendValue').textContent = yen(spendTotal);
    $('allocSpendPct').textContent = '資産未設定';
    $('allocKeepValue').textContent = yen(keepTotal);
    $('allocKeepPct').textContent = '資産未設定';
    $('allocFreeValue').textContent = '—';
    $('allocFreeValue').classList.remove('negative');
    $('allocFreePct').textContent = '資産設定で計算';
    $('allocationOverAlert').hidden = true;
  }

  const renderReserveItem = (goal, kind) => {
    const { target, partialSpent, reserved, ratio } = goalMetrics(goal, allocation);
    const share = stats && stats.current > 0 ? `資産の ${Math.round(reserved / stats.current * 100)}%` : '';
    const subParts = [
      modeDetailLabel(goal),
      goal.deadline ? `${goal.deadline.replaceAll('-', '/')}予定` : '',
      partialSpent ? `使用済み ${yen(partialSpent)}` : ''
    ].filter(Boolean);
    const targetSub = goal.fundingMode === 'lump'
      ? (partialSpent ? `当初 ${yen(target)}` : share || '一括確保')
      : `目標 ${yen(target)}${share ? ` · ${share}` : ''}`;
    return `<article class="reserve-item kind-${kind}" data-goal-card="${goal.id}">
      <div class="reserve-item-top">
        <div>
          <strong>${escapeHtml(goal.name)}</strong>
          <div class="goal-badges"><span class="goal-badge mode">${escapeHtml(modeLabels[goal.fundingMode] || '積立')}</span></div>
        </div>
        <div class="reserve-item-amount">
          <b>${yen(reserved)}</b>
          <small>${escapeHtml(targetSub)}</small>
        </div>
      </div>
      <div class="progress-track"><i style="width:${ratio}%"></i></div>
      <div class="reserve-item-foot">
        <span>${escapeHtml(subParts.join(' · '))}</span>
        <div class="goal-actions">
          <button class="goal-use-button" data-use-goal-id="${goal.id}">使う</button>
          <button class="goal-edit-button" data-edit-goal-id="${goal.id}">編集</button>
          <button class="goal-delete-button" data-delete-goal-id="${goal.id}">削除</button>
        </div>
      </div>
    </article>`;
  };

  const sortByReserved = (a, b) => goalMetrics(b, allocation).reserved - goalMetrics(a, allocation).reserved;
  const sortedSpend = [...spendItems].sort(sortByReserved);
  const sortedKeep = [...keepItems].sort(sortByReserved);

  $('spendReserveTotal').textContent = stats && stats.current > 0
    ? `${yen(spendTotal)} · ${Math.round(spendTotal / stats.current * 100)}%`
    : yen(spendTotal);
  $('spendReserveList').innerHTML = sortedSpend.map(g => renderReserveItem(g, 'spend')).join('');
  $('spendReserveEmpty').hidden = sortedSpend.length > 0;

  $('keepReserveTotal').textContent = stats && stats.current > 0
    ? `${yen(keepTotal)} · ${Math.round(keepTotal / stats.current * 100)}%`
    : yen(keepTotal);
  $('keepReserveList').innerHTML = sortedKeep.map(g => renderReserveItem(g, 'keep')).join('');
  $('keepReserveEmpty').hidden = sortedKeep.length > 0;
}

function assetStats() {
  const a = data.assets || {};
  if (!a.total || !a.asOf || !a.startDate) return null;
  const historical = data.transactions.filter(t => t.date >= a.startDate && t.date <= a.asOf);
  const future = data.transactions.filter(t => t.date > a.asOf);
  const change = netOf(historical);
  return { current: Number(a.total) + netOf(future), opening: Number(a.total) - change, change, a };
}

let assetTrendPoints = [];

function formatTrendDate(dateStr) {
  if (dateStr.length === 4) return `${dateStr}年`;
  if (dateStr.length === 7) return formatMonth(dateStr);
  return dateStr.replaceAll('-', '/');
}

function setAssetInspectIndex(idx) {
  if (!assetTrendPoints.length) return;
  const clamped = Math.max(0, Math.min(assetTrendPoints.length - 1, idx));
  const pt = assetTrendPoints[clamped];
  const xPct = (pt.x / 320) * 100;
  const yPct = (pt.y / 140) * 100;
  const crosshair = $('assetCrosshair');
  const dot = $('assetPointDot');
  crosshair.style.left = `${xPct.toFixed(2)}%`;
  crosshair.hidden = false;
  dot.style.left = `${xPct.toFixed(2)}%`;
  dot.style.top = `${yPct.toFixed(2)}%`;
  dot.hidden = false;
  $('assetInspectDate').textContent = `${formatTrendDate(pt.date)} 時点`;
  $('assetInspectValue').textContent = yen(pt.value);
}

function clearAssetInspect() {
  $('assetCrosshair').hidden = true;
  $('assetPointDot').hidden = true;
  if (assetTrendPoints.length) {
    $('assetInspectDate').textContent = 'グラフをタップして日別の残高を確認';
    $('assetInspectValue').textContent = '';
  } else {
    $('assetInspectDate').textContent = '資産を設定すると推移が表示されます';
    $('assetInspectValue').textContent = '';
  }
}

function renderAssetTrend() {
  const stats = assetStats();
  const deltaEl = $('assetRangeDelta');
  if (!stats) {
    assetTrendPoints = [];
    $('assetTrendLine').setAttribute('d', '');
    $('assetTrendArea').setAttribute('d', '');
    $('assetTrendPeriod').textContent = '資産を設定すると表示されます';
    ['assetTrendStart', 'assetTrendMiddle', 'assetTrendEnd', 'assetTrendMax', 'assetTrendMidY', 'assetTrendMin'].forEach(id => $(id).textContent = '—');
    if (deltaEl) deltaEl.hidden = true;
    clearAssetInspect();
    return;
  }
  const start = new Date(`${stats.a.startDate}T00:00:00`);
  const end = new Date(`${dateValue()}T00:00:00`);
  const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const all = [];
  let balance = stats.opening;
  for (let i = 0; i < days; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const key = dateValue(date);
    balance += netOf(data.transactions.filter(t => t.date === key));
    all.push({ date: key, value: balance });
  }
  const rangeDays = assetRange === 'all' ? days : Number(assetRange);
  let values = all.slice(Math.max(0, all.length - rangeDays));
  if (assetRange === 'all' && values.length > 1095) {
    const yearly = {};
    values.forEach(v => yearly[v.date.slice(0, 4)] = v);
    values = Object.entries(yearly).map(([date, value]) => ({ date, value: value.value }));
  } else if (assetRange === 'all' && values.length > 93) {
    const monthly = {};
    values.forEach(v => monthly[v.date.slice(0, 7)] = v);
    values = Object.entries(monthly).map(([date, value]) => ({ date, value: value.value }));
  }
  const min = Math.min(...values.map(v => v.value));
  const max = Math.max(...values.map(v => v.value));
  const spread = max - min || 1;
  assetTrendPoints = values.map((v, i) => ({
    date: v.date,
    value: v.value,
    x: values.length === 1 ? 160 : (i / (values.length - 1)) * 320,
    y: 120 - ((v.value - min) / spread) * 98
  }));
  const points = assetTrendPoints.map((pt, i) => `${i ? 'L' : 'M'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  const areaPath = assetTrendPoints.length === 1
    ? `M0 ${assetTrendPoints[0].y.toFixed(1)} L320 ${assetTrendPoints[0].y.toFixed(1)} L320 138 L0 138 Z`
    : `${points} L320 138 L0 138 Z`;
  const tick = v => {
    if (v.date.length === 4) return `${v.date}年`;
    const [y, m, d] = v.date.split('-');
    return d ? `${Number(m)}/${Number(d)}` : `${Number(m)}月`;
  };
  $('assetTrendLine').setAttribute('d', assetTrendPoints.length === 1 ? `M0 ${assetTrendPoints[0].y.toFixed(1)} L320 ${assetTrendPoints[0].y.toFixed(1)}` : points);
  $('assetTrendArea').setAttribute('d', areaPath);
  $('assetTrendPeriod').textContent = `${values[0].date.replaceAll('-', '/')} 〜 ${values.at(-1).date.replaceAll('-', '/')}`;
  $('assetTrendMax').textContent = shortYen(max);
  $('assetTrendMidY').textContent = shortYen((max + min) / 2);
  $('assetTrendMin').textContent = shortYen(min);
  $('assetTrendStart').textContent = tick(values[0]);
  $('assetTrendMiddle').textContent = tick(values[Math.floor((values.length - 1) / 2)]);
  $('assetTrendEnd').textContent = tick(values.at(-1));

  if (deltaEl && values.length >= 1) {
    const firstVal = values[0].value;
    const lastVal = values.at(-1).value;
    const diff = lastVal - firstVal;
    const pct = firstVal > 0 ? ` (${diff >= 0 ? '+' : ''}${(diff / firstVal * 100).toFixed(1)}%)` : '';
    deltaEl.hidden = false;
    deltaEl.textContent = `期間比 ${diff >= 0 ? '+' : '−'}${yen(Math.abs(diff))}${pct}`;
  }

  clearAssetInspect();
  document.querySelectorAll('#assetRangeControl button').forEach(b => b.classList.toggle('active', b.dataset.range === String(assetRange)));
}

function renderAssets() {
  const stats = assetStats();
  const { spendTotal, keepTotal, totalReserved } = reserveSummary();
  $('assetCurrentValue').textContent = stats ? yen(stats.current) : '未設定';
  $('assetCurrentNote').textContent = stats ? `${stats.a.asOf.replaceAll('-', '/')}時点の実残高を基準にしています` : '最初に現在の資産を入力してください';
  $('assetSpendReservedValue').textContent = yen(spendTotal);
  $('assetNetValue').textContent = stats ? yen(stats.current - spendTotal) : '—';
  $('assetKeepReservedValue').textContent = yen(keepTotal);
  $('assetAvailableValue').textContent = stats ? yen(stats.current - totalReserved) : '—';
  renderAssetTrend();
}

function monthAfterStart(month) {
  const [year, number] = month.split('-').map(Number);
  const next = new Date(year, number, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
}

function prevMonthOf(month) {
  const [year, number] = month.split('-').map(Number);
  const prev = new Date(year, number - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

function daysRemainingInMonth(month) {
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(year, number, 0).getDate();
  const todayMonth = monthValue();
  if (month < todayMonth) return 0;
  if (month > todayMonth) return lastDay;
  const todayDay = Number(dateValue().slice(8, 10));
  return Math.max(1, lastDay - todayDay + 1);
}

function renderCategoryDonut(entries, totalExpense) {
  const wrap = $('categoryDonutWrap');
  const svg = $('categoryDonutSvg');
  if (!wrap || !svg) return;
  if (!entries.length || totalExpense <= 0) {
    wrap.hidden = true;
    svg.innerHTML = '';
    return;
  }
  wrap.hidden = false;
  $('donutTotalValue').textContent = yen(totalExpense);
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const gap = entries.length > 1 ? 2.5 : 0;
  const segments = entries.map(([name, amount]) => {
    const share = amount / totalExpense;
    const rawLen = share * circumference;
    const drawLen = Math.max(2, rawLen - gap);
    const { color } = categoryMeta(name);
    const seg = `<circle class="donut-seg" cx="90" cy="90" r="${radius}" stroke="${color}" stroke-dasharray="${drawLen.toFixed(2)} ${(circumference - drawLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
    offset += rawLen;
    return seg;
  }).join('');
  svg.innerHTML = `<circle class="donut-track" cx="90" cy="90" r="${radius}"/>${segments}`;
}

function renderAnalysis() {
  const current = currentMonth();
  const budgetMonths = Object.keys(data.budgets || {}).filter(m => amountOf(data.budgets[m]) > 0);
  const months = [...new Set([...data.transactions.map(t => String(t.date || '').slice(0, 7)), ...budgetMonths, current])].filter(Boolean).sort().reverse();
  if (!analysisMonth || !months.includes(analysisMonth)) analysisMonth = months[0];
  const { records, expense, balance } = monthStats(analysisMonth);
  const expenses = records.filter(t => t.type === 'expense');
  const budget = budgetFor(analysisMonth);
  const sums = {};
  expenses.forEach(t => sums[t.category] = (sums[t.category] || 0) + amountOf(t.amount));
  const entries = Object.entries(sums).sort((a, b) => b[1] - a[1]);
  $('analysisMonthSelect').innerHTML = months.map(month => `<option value="${month}" ${month === analysisMonth ? 'selected' : ''}>${formatMonth(month)}</option>`).join('');
  $('analysisMonth').textContent = `${formatMonth(analysisMonth)}の収支を振り返ります。`;
  $('analysisExpenseLabel').textContent = `${formatMonth(analysisMonth)}の支出`;

  const recentMonths = months.slice(0, 6);
  const chronoMonths = [...recentMonths].reverse();
  const barData = chronoMonths.map(month => ({ month, ...monthStats(month) }));
  const maxBarVal = Math.max(1, ...barData.flatMap(d => [d.income, d.expense]));
  const barChartEl = $('monthlyBarChart');
  if (barChartEl) {
    barChartEl.innerHTML = barData.map(d => {
      const incH = d.income > 0 ? Math.max(6, Math.round(d.income / maxBarVal * 76)) : 4;
      const expH = d.expense > 0 ? Math.max(6, Math.round(d.expense / maxBarVal * 76)) : 4;
      const mLabel = `${Number(d.month.split('-')[1])}月`;
      return `<button type="button" class="bar-col ${d.month === analysisMonth ? 'active' : ''}" data-analysis-month="${d.month}" aria-label="${formatMonth(d.month)}を表示">
        <div class="bar-pair">
          <i class="bar-inc" style="height:${incH}px" title="収入 ${yen(d.income)}"></i>
          <i class="bar-exp" style="height:${expH}px" title="支出 ${yen(d.expense)}"></i>
        </div>
        <span>${mLabel}</span>
      </button>`;
    }).join('');
  }

  $('monthlyAnalysisList').innerHTML = recentMonths.map(month => {
    const stats = monthStats(month);
    return `<button class="monthly-analysis-item ${month === analysisMonth ? 'active' : ''}" data-analysis-month="${month}"><span>${formatMonth(month)}</span><b class="${stats.balance < 0 ? 'negative' : ''}">${stats.balance >= 0 ? '+' : ''}${yen(stats.balance)}</b></button>`;
  }).join('');

  $('analysisExpense').textContent = yen(expense);
  $('analysisBudget').textContent = budget
    ? `予算 ${yen(budget)}（${Math.round(expense / budget * 100)}%）· ${expense > budget ? yen(expense - budget) + ' オーバー' : '残り ' + yen(budget - expense)}`
    : (analysisMonth >= monthValue() ? '予算を設定すると比較できます' : 'この月の予算記録はありません');
  const prevStats = monthStats(prevMonthOf(analysisMonth));
  const compareEl = $('analysisCompare');
  if (prevStats.expense > 0) {
    const diff = expense - prevStats.expense;
    compareEl.hidden = false;
    compareEl.textContent = `先月比 ${diff === 0 ? '±¥0' : (diff > 0 ? '+' : '−') + yen(Math.abs(diff))}`;
  } else {
    compareEl.hidden = true;
  }
  $('analysisBudgetProgress').style.width = budget ? `${Math.min(100, expense / budget * 100)}%` : '0%';
  $('analysisTotal').textContent = expense ? `合計 ${yen(expense)}` : '—';

  renderCategoryDonut(entries, expense);

  $('categoryAnalysis').innerHTML = entries.length
    ? entries.map(([name, amount]) => {
      const pct = Math.round(amount / expense * 100);
      const { color } = categoryMeta(name);
      return `<article>
        <div class="analysis-row-left">
          ${categoryIconHtml(name, true, true)}
          <div class="analysis-row-meta">
            <div class="analysis-row-top">
              <strong>${escapeHtml(name)}</strong>
              <b>${yen(amount)}</b>
            </div>
            <div class="analysis-row-sub">
              <div class="cat-meter"><i style="width:${pct}%;--cat-color:${color}"></i></div>
              <small>${pct}%</small>
            </div>
          </div>
        </div>
      </article>`;
    }).join('')
    : '<p class="goal-note">この月の支出を入力すると、カテゴリ別に表示されます。</p>';

  const largest = [...expenses].sort((a, b) => amountOf(b.amount) - amountOf(a.amount)).slice(0, 5);
  $('largeExpenses').innerHTML = largest.length
    ? largest.map(t => `<article>
        <div class="analysis-row-left">
          ${categoryIconHtml(t.category, true)}
          <div class="analysis-row-meta">
            <div class="analysis-row-top">
              <strong>${escapeHtml(t.memo) || escapeHtml(t.category)}</strong>
              <b>${yen(t.amount)}</b>
            </div>
            <div class="analysis-row-sub">
              <small>${escapeHtml(t.category)} · ${t.date.replaceAll('-', '/')}</small>
            </div>
          </div>
        </div>
      </article>`).join('')
    : '<p class="goal-note">大きな支出はまだありません。</p>';

  const top = entries[0];
  const deficit = Number.isFinite(balance) && balance < 0;
  $('analysisInsight').textContent = !records.length
    ? '明細を入力すると、気づきを表示します。'
    : deficit
      ? `${formatMonth(analysisMonth)}は ${yen(-balance)} の赤字でした。必要なら回復目標として管理できます。`
      : top
        ? `${formatMonth(analysisMonth)}でいちばん大きい支出は「${top[0]}」で、全体の${Math.round(top[1] / expense * 100)}%です。`
        : '';
  const closed = analysisMonth < monthValue();
  const existing = data.goals.some(g => g.sourceMonth === analysisMonth);
  $('deficitRecoveryPrompt').hidden = !(closed && deficit && !existing);
  $('deficitRecoveryTitle').textContent = deficit ? `${formatMonth(analysisMonth)}は ${yen(-balance)} の赤字でした` : '';
  $('deficitRecoveryNote').textContent = deficit ? '回復目標を作るかは自分で選べます。' : '';
}

function renderBackupStatus() {
  const count = data.transactions.length;
  const last = Number(data.lastBackupAt) || 0;
  const now = Date.now();
  const dayMs = 86400000;
  let warn = false;
  let message = '';

  if (count === 0 && !last) {
    message = 'まだ記録がありません。データがたまったらバックアップできます。';
  } else if (!last) {
    const oldestCreated = data.transactions.reduce((min, t) => Math.min(min, Number(t.createdAt) || now), now);
    const daysSinceFirst = Math.floor((now - oldestCreated) / dayMs);
    warn = count >= 10 || daysSinceFirst >= 7;
    message = warn
      ? 'まだバックアップされていません。端末のデータ保護のため、定期的なバックアップをおすすめします。'
      : 'まだバックアップされていません。大切な記録はJSONで保存できます。';
  } else {
    const daysAgo = Math.max(0, Math.floor((now - last) / dayMs));
    const formatted = dateValue(new Date(last)).replaceAll('-', '/');
    const agoLabel = daysAgo === 0 ? '今日' : `${daysAgo}日前`;
    warn = count > 0 && daysAgo >= 30;
    message = warn
      ? `最終バックアップ：${formatted}（${agoLabel}）— そろそろバックアップをおすすめします。`
      : `最終バックアップ：${formatted}（${agoLabel}）`;
  }

  $('settingsButton').classList.toggle('has-badge', warn);
  const el = $('backupStatus');
  if (el) {
    el.textContent = message;
    el.classList.toggle('warn', warn);
  }
}

function setView(view) {
  document.body.dataset.view = view;
  $('reservesView').hidden = view !== 'reserves';
  $('analysisView').hidden = view !== 'analysis';
  $('assetsView').hidden = view !== 'assets';
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $('addTransaction').hidden = view !== 'household';
}

function render() {
  const month = currentMonth();
  $('currentMonth').textContent = formatMonth(month);
  const list = data.transactions.filter(t => t.date.startsWith(month));
  const income = list.filter(t => t.type === 'income').reduce((s, t) => s + amountOf(t.amount), 0);
  const expense = list.filter(t => t.type === 'expense').reduce((s, t) => s + amountOf(t.amount), 0);
  $('monthlyIncome').textContent = yen(income);
  $('monthlyExpense').textContent = yen(expense);
  $('monthlyBalance').textContent = yen(income - expense);

  const budget = budgetFor(month);
  $('budgetCardTitle').textContent = month === monthValue() ? '今月の予算' : `${Number(month.split('-')[1])}月の予算`;
  const miniTrack = $('budgetMiniTrack');
  const miniBar = $('budgetMiniBar');
  if (budget) {
    const rem = budget - expense;
    const pct = Math.min(100, expense / budget * 100);
    if (miniTrack && miniBar) {
      miniTrack.hidden = false;
      miniBar.style.width = `${pct}%`;
      miniBar.classList.toggle('over', rem < 0);
    }
    if (rem >= 0) {
      $('budgetValue').textContent = `残り ${yen(rem)}`;
      $('budgetValue').classList.remove('negative');
      const remDays = month === monthValue() ? daysRemainingInMonth(month) : 0;
      $('budgetNote').textContent = remDays > 0
        ? `予算 ${yen(budget)} · 1日 ${yen(Math.floor(rem / remDays))}`
        : `予算 ${yen(budget)}（${Math.round(expense / budget * 100)}%使用）`;
    } else {
      $('budgetValue').textContent = `${yen(-rem)} 超過`;
      $('budgetValue').classList.add('negative');
      $('budgetNote').textContent = `予算 ${yen(budget)} / 支出 ${yen(expense)}`;
    }
  } else {
    if (miniTrack) miniTrack.hidden = true;
    $('budgetValue').textContent = '未設定';
    $('budgetValue').classList.remove('negative');
    $('budgetNote').textContent = '支出の上限を決めましょう';
  }

  const stats = assetStats();
  const { spendTotal } = reserveSummary();
  $('assetValue').textContent = stats ? yen(stats.current) : '未入力';
  $('assetNote').textContent = stats
    ? (spendTotal > 0 ? `実質残る ${yen(stats.current - spendTotal)}` : `${stats.a.asOf.replaceAll('-', '/')} 時点`)
    : '収支とは別に管理します';

  renderReserves();
  renderAssets();
  renderAnalysis();
  renderBackupStatus();

  $('transactionCount').textContent = `${list.length}件`;

  renderGoals();

  const visible = filter === 'all' ? list : list.filter(t => t.type === filter);
  const container = $('transactionList');
  const sortedVisible = [...visible].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const grouped = new Map();
  sortedVisible.forEach(t => {
    const key = t.date || '';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(t);
  });
  container.innerHTML = [...grouped.entries()].map(([dateKey, items]) => {
    const d = new Date(dateKey + 'T00:00:00');
    const dateLabel = Number.isNaN(d.getTime())
      ? dateKey
      : d.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
    const dayNet = netOf(items);
    const dayNetLabel = dayNet === 0 ? '±¥0' : `${dayNet > 0 ? '+' : '−'}${yen(Math.abs(dayNet))}`;
    const rows = items.map(t => {
      const linkedGoal = t.goalId ? data.goals.find(g => g.id === t.goalId) : null;
      const goalTag = linkedGoal ? ` · ${escapeHtml(linkedGoal.name)}${t.goalAction === 'partial' ? 'から一部使用' : ''}` : '';
      return `<article class="transaction" data-id="${t.id}">${categoryIconHtml(t.category)}<div class="transaction-info"><strong>${escapeHtml(t.memo) || escapeHtml(t.category)}</strong><span>${escapeHtml(t.category)}${goalTag}</span></div><span class="transaction-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${yen(t.amount)}</span></article>`;
    }).join('');
    return `<div class="tx-group"><div class="tx-group-header"><span>${escapeHtml(dateLabel)}</span><span>${dayNetLabel}</span></div><div class="tx-group-card">${rows}</div></div>`;
  }).join('');
  $('emptyState').hidden = visible.length > 0;
  const filterText = filter === 'all' ? 'すべて' : filter === 'income' ? '収入' : '支出';
  if ($('filterLabel')) $('filterLabel').textContent = filterText;
  else $('filterButton').textContent = filterText + ' ▾';
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}

function syncTransactionGoalUI(autoPickAction = false) {
  const isExpense = selectedType === 'expense';
  $('goalLinkRow').hidden = !isExpense;
  const goalId = isExpense ? $('goalLink').value : '';
  $('goalActionRow').hidden = !goalId;
  if (goalId && autoPickAction) {
    const goal = data.goals.find(g => g.id === goalId);
    if (goal) {
      $('goalActionInput').value = (goal.fundingMode === 'lump' || goalPurpose(goal) === 'keep') ? 'partial' : 'complete';
    }
  }
}

function openTransaction(transaction = null, preset = null) {
  const editing = !!transaction;
  $('transactionDialogTitle').textContent = editing ? '明細を編集' : (preset?.title || '明細を追加');
  $('transactionId').value = transaction?.id || '';
  selectedType = transaction?.type || preset?.type || 'expense';
  $('amount').value = transaction?.amount || preset?.amount || '';
  $('transactionDate').value = transaction?.date || preset?.date || dateValue();
  $('memo').value = transaction?.memo || preset?.memo || '';
  $('newCategoryName').value = '';

  const allocation = goalAllocationMap();
  const activeGoalId = transaction?.goalId || preset?.goalId || '';
  $('goalLink').innerHTML = '<option value="">目標・確保に紐付けない</option>' + data.goals
    .filter(g => g.type === 'save' && (!g.spentTransactionId || g.spentTransactionId === transaction?.id))
    .map(g => {
      const { reserved } = goalMetrics(g, allocation);
      const label = `[${purposeLabels[goalPurpose(g)]}] ${g.name}（確保中 ${yen(reserved)}）`;
      return `<option value="${g.id}" ${g.id === activeGoalId ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    })
    .join('');

  $('goalActionInput').value = transaction?.goalAction || preset?.goalAction || 'complete';
  setType(selectedType, transaction?.category || preset?.category);
  syncTransactionGoalUI(!editing && !preset?.goalAction);
  $('deleteTransaction').hidden = !editing;
  $('transactionDialog').showModal();
}

let suggestedMonthlyAmount = 0;

function updateMonthlyHint() {
  const mode = $('goalFundingModeInput').value;
  const hint = $('goalMonthlyHint');
  if (mode !== 'fixed') {
    hint.hidden = true;
    return;
  }
  const target = Math.max(0, amountOf($('goalTargetInput').value));
  const initial = Math.max(0, amountOf($('goalInitialInput').value));
  const deadline = $('goalDeadlineInput').value;
  const start = $('goalStartInput').value || dateValue();
  if (!target || !deadline) {
    hint.hidden = true;
    return;
  }
  const startMonth = start.slice(0, 7) > monthValue() ? start.slice(0, 7) : monthValue();
  const endMonth = deadline.slice(0, 7);
  const count = monthsBetween(startMonth, endMonth).length;
  const need = Math.max(0, target - initial);
  if (count <= 0 || need <= 0) {
    hint.hidden = true;
    return;
  }
  suggestedMonthlyAmount = Math.ceil(need / count);
  $('goalMonthlyHintText').textContent = `期限まであと${count}か月：目安 月 ${yen(suggestedMonthlyAmount)}`;
  hint.hidden = false;
}

function syncGoalDialogFields() {
  const purpose = $('goalPurposeInput').value;
  const modeSelect = $('goalFundingModeInput');
  const lumpOption = modeSelect.querySelector('option[value="lump"]');
  if (purpose === 'restore') {
    if (lumpOption) lumpOption.disabled = true;
    if (modeSelect.value === 'lump') modeSelect.value = 'surplus';
  } else {
    if (lumpOption) lumpOption.disabled = false;
  }

  const mode = modeSelect.value;
  const isLump = mode === 'lump';
  const isFixed = mode === 'fixed';

  $('goalTargetRow').hidden = isLump;
  $('goalTargetInput').required = !isLump;
  $('goalTargetLabel').textContent = purpose === 'restore' ? '回復する金額' : '目標金額';

  $('goalInitialLabel').textContent = isLump ? '確保する金額' : '今ある資産から確保する額（任意）';
  $('goalInitialInput').required = isLump;
  $('goalInitialInput').min = isLump ? '1' : '0';

  $('goalMonthlyRow').hidden = !isFixed;
  $('goalMonthlyAmountInput').required = isFixed;
  $('goalFixedPolicyRow').hidden = !isFixed;

  $('goalPriorityRow').hidden = isLump;
  $('goalStartRow').hidden = isLump;
  $('goalStartInput').required = !isLump;
  $('goalDeadlineLabel').textContent = isLump ? '使う予定日' : '目標期限';

  updateMonthlyHint();
}

function openGoalDialog(goal = null, preset = null) {
  const dialog = $('goalDialog');
  const editing = !!goal;
  const purpose = preset?.purpose || (goal ? goalPurpose(goal) : 'spend');
  const fundingMode = preset?.fundingMode || goal?.fundingMode || (purpose === 'restore' ? 'surplus' : 'fixed');

  dialog.dataset.sourceMonth = preset?.sourceMonth ?? goal?.sourceMonth ?? '';
  dialog.querySelector('.modal-header h2').textContent = preset?.title || (editing ? '目標・確保を編集' : '目標・確保を追加');
  $('goalId').value = goal?.id || '';
  $('goalPurposeInput').value = purpose;
  $('goalFundingModeInput').value = fundingMode;
  $('goalNameInput').value = preset?.name ?? goal?.name ?? '';
  $('goalTargetInput').value = preset?.target ?? (goal ? goalTarget(goal) : '');
  $('goalInitialInput').value = goal ? (goal.initialAmount || (fundingMode === 'lump' ? goalTarget(goal) : '')) : '';
  $('goalMonthlyAmountInput').value = goal?.monthlyAmount || '';
  $('goalFixedPolicyInput').value = goal?.fixedPolicy || 'surplus_only';
  $('goalPriorityInput').value = goal?.priority || 'normal';
  $('goalStartInput').value = preset?.startDate || goal?.startDate || dateValue();
  $('goalDeadlineInput').value = goal?.deadline || '';
  syncGoalDialogFields();
  dialog.showModal();
}

function setType(type, selectedCategory) {
  selectedType = type;
  document.querySelectorAll('.type-switch button').forEach(b => b.classList.toggle('selected', b.dataset.type === type));
  categoryOptions(type, selectedCategory);
  syncTransactionGoalUI(false);
}

function toggleNewCategory() {
  const adding = $('category').value === '__new__';
  $('newCategoryRow').hidden = !adding;
  $('newCategoryName').required = adding;
  if (adding) $('newCategoryName').focus();
}

$('addTransaction').onclick = () => openTransaction();
document.querySelectorAll('.type-switch button').forEach(b => b.onclick = () => setType(b.dataset.type));
$('category').onchange = toggleNewCategory;
$('goalLink').onchange = () => syncTransactionGoalUI(true);

$('goalPurposeInput').onchange = syncGoalDialogFields;
$('goalFundingModeInput').onchange = syncGoalDialogFields;
['goalTargetInput', 'goalInitialInput', 'goalStartInput', 'goalDeadlineInput'].forEach(id => {
  $(id).addEventListener('input', updateMonthlyHint);
  $(id).addEventListener('change', updateMonthlyHint);
});
$('applyMonthlyHint').onclick = () => {
  if (suggestedMonthlyAmount > 0) $('goalMonthlyAmountInput').value = suggestedMonthlyAmount;
};

$('transactionForm').addEventListener('submit', e => {
  e.preventDefault();
  const amount = Number($('amount').value);
  if (!amount) return;
  const id = $('transactionId').value;
  let category = $('category').value;
  if (category === '__new__') {
    category = $('newCategoryName').value.trim();
    if (!category) return $('newCategoryName').focus();
    if (!allCategories(selectedType).includes(category)) data.categories[selectedType].push(category);
  }
  const existingTx = id ? data.transactions.find(t => t.id === id) : null;
  const linkedGoalId = selectedType === 'expense' ? ($('goalLink').value || null) : null;
  const goalAction = linkedGoalId ? ($('goalActionInput').value || 'complete') : null;
  const tx = {
    id: id || crypto.randomUUID(),
    type: selectedType,
    amount,
    category,
    date: $('transactionDate').value,
    memo: $('memo').value.trim(),
    goalId: linkedGoalId,
    goalAction,
    createdAt: existingTx ? existingTx.createdAt : Date.now()
  };

  const prevGoal = id ? data.goals.find(g => g.spentTransactionId === id) : null;
  if (prevGoal && (tx.type !== 'expense' || tx.goalId !== prevGoal.id || tx.goalAction !== 'complete')) {
    unlinkGoalTransaction(id);
  }

  const transactionsWithoutCurrent = id ? data.transactions.filter(t => t.id !== id) : data.transactions;
  const goal = tx.goalId ? data.goals.find(g => g.id === tx.goalId) : null;
  const reservedBefore = (goal && tx.goalAction === 'complete')
    ? goalReservedBefore(goal, transactionsWithoutCurrent, id || null)
    : 0;

  if (id) data.transactions = data.transactions.map(t => t.id === id ? tx : t);
  else data.transactions.push(tx);

  if (goal?.type === 'save' && tx.type === 'expense' && tx.goalAction === 'complete' && (!goal.spentTransactionId || goal.spentTransactionId === tx.id)) {
    const shortfall = Math.max(0, tx.amount - reservedBefore);
    goal.spentTransactionId = tx.id;
    const existingRestore = data.goals.find(g => g.sourceTransactionId === tx.id);
    if (shortfall > 0) {
      if (existingRestore) {
        existingRestore.target = shortfall;
        existingRestore.startDate = tx.date;
        existingRestore.customTarget = true;
      } else {
        data.goals.push(normalizeGoal({
          id: crypto.randomUUID(),
          type: 'restore',
          purpose: 'restore',
          fundingMode: 'surplus',
          name: `${goal.name}の不足分を回復`,
          target: shortfall,
          initialAmount: 0,
          priority: goal.priority,
          startDate: tx.date,
          deadline: goal.deadline || '',
          sourceTransactionId: tx.id,
          customTarget: true
        }));
      }
    } else if (existingRestore) {
      data.goals = data.goals.filter(g => g.id !== existingRestore.id);
    }
  }

  persist();
  $('transactionDialog').close();
  render();
});

$('deleteTransaction').onclick = () => {
  const id = $('transactionId').value;
  if (confirm('この明細を削除しますか？')) {
    data.transactions = data.transactions.filter(t => t.id !== id);
    unlinkGoalTransaction(id);
    persist();
    $('transactionDialog').close();
    render();
  }
};

$('transactionList').onclick = e => {
  const row = e.target.closest('.transaction');
  if (row) openTransaction(data.transactions.find(t => t.id === row.dataset.id));
};

$('previousMonth').onclick = () => changeMonth(-1);
$('nextMonth').onclick = () => changeMonth(1);
$('monthPicker').onclick = () => $('monthInput').showPicker?.() || $('monthInput').click();
$('monthInput').onchange = render;

function changeMonth(amount) {
  const [y, m] = currentMonth().split('-').map(Number);
  const next = new Date(y, m - 1 + amount, 1);
  $('monthInput').value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
  render();
}

$('filterButton').onclick = () => {
  filter = filter === 'all' ? 'expense' : filter === 'expense' ? 'income' : 'all';
  render();
};

$('addGoal').onclick = () => openGoalDialog(null, { purpose: 'spend', fundingMode: 'fixed', title: '目標を追加' });
$('addReserve').onclick = () => openGoalDialog(null, { purpose: 'spend', fundingMode: 'lump', title: '確保枠を追加' });
$('openReservesFromAssets').onclick = () => setView('reserves');

$('goalForm').addEventListener('submit', e => {
  e.preventDefault();
  const dialog = $('goalDialog');
  const editId = $('goalId').value;
  const sourceMonth = dialog.dataset.sourceMonth || '';
  const purpose = $('goalPurposeInput').value;
  const type = purpose === 'restore' ? 'restore' : 'save';
  const fundingMode = purpose === 'restore' && $('goalFundingModeInput').value === 'lump'
    ? 'surplus'
    : $('goalFundingModeInput').value;
  const name = $('goalNameInput').value.trim() || (fundingMode === 'lump' ? '確保枠' : '新しい目標');
  const initialAmount = Math.max(0, Number($('goalInitialInput').value) || 0);
  const target = fundingMode === 'lump' ? initialAmount : Math.max(1, Number($('goalTargetInput').value) || 0);
  const monthlyAmount = fundingMode === 'fixed' ? Math.max(1, Number($('goalMonthlyAmountInput').value) || 0) : 0;
  const fixedPolicy = fundingMode === 'fixed' ? $('goalFixedPolicyInput').value : 'surplus_only';
  const priority = $('goalPriorityInput').value || 'normal';
  const startDate = $('goalStartInput').value || dateValue();
  const deadline = $('goalDeadlineInput').value;

  if (editId) {
    const existing = data.goals.find(g => g.id === editId);
    if (existing) {
      const autoDeficit = existing.sourceMonth ? Math.max(0, -monthStats(existing.sourceMonth).balance) : null;
      existing.type = type;
      existing.purpose = purpose;
      existing.fundingMode = fundingMode;
      existing.name = name;
      existing.target = target;
      existing.initialAmount = initialAmount;
      existing.monthlyAmount = monthlyAmount;
      existing.fixedPolicy = fixedPolicy;
      existing.priority = priority;
      existing.startDate = startDate;
      existing.deadline = deadline;
      if (type !== 'restore') {
        existing.customTarget = false;
      } else if (autoDeficit !== null && target !== autoDeficit) {
        existing.customTarget = true;
      }
    }
  } else {
    data.goals.push(normalizeGoal({
      id: crypto.randomUUID(),
      type,
      purpose,
      fundingMode,
      name,
      target,
      initialAmount,
      monthlyAmount,
      fixedPolicy,
      priority,
      startDate,
      deadline,
      sourceMonth
    }));
  }
  dialog.dataset.sourceMonth = '';
  $('goalId').value = '';
  persist();
  dialog.close();
  render();
});

function handleGoalActionClick(e) {
  const priorityBtn = e.target.closest('.priority-button');
  if (priorityBtn) {
    const goal = data.goals.find(g => g.id === priorityBtn.dataset.goalId);
    if (!goal) return;
    const cycle = ['highest', 'high', 'normal', 'low'];
    goal.priority = cycle[(cycle.indexOf(goal.priority) + 1) % cycle.length];
    persist();
    render();
    return;
  }
  const useBtn = e.target.closest('[data-use-goal-id]');
  if (useBtn) {
    const goal = data.goals.find(g => g.id === useBtn.dataset.useGoalId);
    if (!goal) return;
    openTransaction(null, {
      title: `「${goal.name}」から使う`,
      type: 'expense',
      goalId: goal.id,
      goalAction: (goal.fundingMode === 'lump' || goalPurpose(goal) === 'keep') ? 'partial' : 'complete',
      memo: goal.name
    });
    return;
  }
  const editBtn = e.target.closest('[data-edit-goal-id]');
  if (editBtn) {
    const goal = data.goals.find(g => g.id === editBtn.dataset.editGoalId);
    if (goal) openGoalDialog(goal);
    return;
  }
  const deleteBtn = e.target.closest('[data-delete-goal-id]');
  if (deleteBtn) {
    const goal = data.goals.find(g => g.id === deleteBtn.dataset.deleteGoalId);
    if (!goal || !confirm(`「${goal.name}」を削除しますか？`)) return;
    data.goals = data.goals.filter(g => g.id !== goal.id);
    data.transactions.forEach(t => {
      if (t.goalId === goal.id) {
        t.goalId = null;
        t.goalAction = null;
      }
    });
    persist();
    render();
  }
}

$('goalList').onclick = handleGoalActionClick;
$('spendReserveList').onclick = handleGoalActionClick;
$('keepReserveList').onclick = handleGoalActionClick;

$('analysisMonthSelect').onchange = e => { analysisMonth = e.target.value; renderAnalysis(); };
function handleAnalysisMonthPick(e) {
  const button = e.target.closest('[data-analysis-month]');
  if (!button) return;
  analysisMonth = button.dataset.analysisMonth;
  renderAnalysis();
}
$('monthlyAnalysisList').onclick = handleAnalysisMonthPick;
$('monthlyBarChart')?.addEventListener('click', handleAnalysisMonthPick);

$('addDeficitRecovery').onclick = () => {
  const stats = monthStats(analysisMonth);
  if (stats.balance >= 0) return;
  openGoalDialog(null, {
    title: '赤字を回復する目標',
    purpose: 'restore',
    fundingMode: 'surplus',
    name: `${formatMonth(analysisMonth)}の赤字を回復`,
    target: -stats.balance,
    startDate: monthAfterStart(analysisMonth),
    sourceMonth: analysisMonth
  });
};

$('assetRangeControl').onclick = e => {
  const button = e.target.closest('button[data-range]');
  if (!button) return;
  assetRange = button.dataset.range;
  renderAssetTrend();
};

const assetTrendSvg = $('assetTrendSvg');
if (assetTrendSvg) {
  let draggingTrend = false;
  const inspectFromClientX = clientX => {
    if (!assetTrendPoints.length) return;
    const rect = assetTrendSvg.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (assetTrendPoints.length - 1));
    setAssetInspectIndex(idx);
  };
  assetTrendSvg.addEventListener('pointerdown', e => {
    if (!assetTrendPoints.length) return;
    draggingTrend = true;
    assetTrendSvg.setPointerCapture?.(e.pointerId);
    inspectFromClientX(e.clientX);
  });
  assetTrendSvg.addEventListener('pointermove', e => {
    if (!draggingTrend && e.pointerType !== 'mouse') return;
    if (draggingTrend || e.buttons === 1) inspectFromClientX(e.clientX);
  });
  assetTrendSvg.addEventListener('pointerup', () => { draggingTrend = false; });
  assetTrendSvg.addEventListener('pointercancel', () => { draggingTrend = false; });
}

let budgetGuideMonth = '';
let budgetGuideCtx = null;

function budgetGuideContext(targetMonth) {
  const allPastMonths = [...new Set(
    data.transactions
      .map(t => String(t.date || '').slice(0, 7))
      .filter(m => m && m < targetMonth)
  )].sort().reverse().slice(0, 3);

  const pastStats = allPastMonths.map(m => ({ month: m, ...monthStats(m) }));
  const expMonths = pastStats.filter(s => s.expense > 0);
  const incMonths = pastStats.filter(s => s.income > 0);

  const avgExpense = expMonths.length
    ? Math.round(expMonths.reduce((s, x) => s + x.expense, 0) / expMonths.length)
    : 0;
  const avgIncome = incMonths.length
    ? Math.round(incMonths.reduce((s, x) => s + x.income, 0) / incMonths.length)
    : 0;
  const minIncome = incMonths.length ? Math.min(...incMonths.map(x => x.income)) : 0;
  const maxIncome = incMonths.length ? Math.max(...incMonths.map(x => x.income)) : 0;

  const currentStats = monthStats(targetMonth);

  let fixedMonthlyTotal = 0;
  let fixedAlwaysTotal = 0;
  data.goals.forEach(g => {
    if (g.spentTransactionId || g.fundingMode !== 'fixed') return;
    const monthly = Math.max(0, amountOf(g.monthlyAmount));
    if (!monthly) return;
    const target = goalTarget(g);
    if (amountOf(g.initialAmount) >= target) return;
    if (!isGoalActiveInMonth(g, targetMonth, data.transactions)) return;
    fixedMonthlyTotal += monthly;
    if (g.fixedPolicy === 'always') fixedAlwaysTotal += monthly;
  });

  return {
    targetMonth,
    expMonthCount: expMonths.length,
    incMonthCount: incMonths.length,
    avgExpense,
    avgIncome,
    minIncome,
    maxIncome,
    currentIncome: currentStats.income,
    currentExpense: currentStats.expense,
    fixedMonthlyTotal,
    fixedAlwaysTotal
  };
}

function setBudgetGuideOpen(open) {
  $('budgetGuidePanel').hidden = !open;
  $('budgetGuideToggle').setAttribute('aria-expanded', String(open));
  $('budgetGuideArrow').textContent = open ? '▴' : '▾';
}

function renderBudgetFeedback() {
  const ctx = budgetGuideCtx;
  if (!ctx) return;
  const raw = $('monthlyBudgetInput').value.trim();
  const val = raw === '' ? 0 : Math.max(0, amountOf(raw));

  document.querySelectorAll('#budgetPresets .budget-preset').forEach(btn => {
    btn.classList.toggle('active', val > 0 && Number(btn.dataset.budgetAmount) === val);
  });

  const feedbackEl = $('budgetFeedback');
  if (!val) {
    const hasHints = ctx.avgExpense > 0 || ctx.avgIncome > 0 || ctx.currentIncome > 0 || ctx.fixedMonthlyTotal > 0;
    feedbackEl.innerHTML = hasHints
      ? '<p class="info">上の目安をタップするか、金額を入力すると現実味をチェックします。</p>'
      : '';
    return;
  }

  const lines = [];

  if (ctx.currentExpense > 0 && val < ctx.currentExpense) {
    lines.push({
      tone: 'danger',
      text: `この月はすでに ${yen(ctx.currentExpense)} 支出しています（予算より ${yen(ctx.currentExpense - val)} オーバー）。`
    });
  }

  if (ctx.avgExpense > 0) {
    const ratio = val / ctx.avgExpense;
    if (ratio < 0.8) {
      lines.push({
        tone: 'warn',
        text: `過去平均支出（${yen(ctx.avgExpense)}）より ${yen(ctx.avgExpense - val)} 少なめです（かなり引き締めペース）。`
      });
    } else if (ratio <= 0.98) {
      lines.push({
        tone: 'ok',
        text: `過去平均支出（${yen(ctx.avgExpense)}）より ${yen(ctx.avgExpense - val)} 節約する現実的な目標です。`
      });
    } else if (ratio <= 1.1) {
      lines.push({
        tone: 'ok',
        text: `過去平均支出（${yen(ctx.avgExpense)}）とほぼ同じ無理のないペースです。`
      });
    } else {
      lines.push({
        tone: 'info',
        text: `過去平均支出（${yen(ctx.avgExpense)}）より ${yen(val - ctx.avgExpense)} ゆとりがあります。`
      });
    }
  }

  const needed = val + ctx.fixedMonthlyTotal;
  const fixedNote = ctx.fixedMonthlyTotal > 0 ? `定額積立 ${yen(ctx.fixedMonthlyTotal)} を含めて` : '';

  if (ctx.currentIncome > 0) {
    const diff = ctx.currentIncome - needed;
    if (diff >= 0) {
      lines.push({
        tone: 'ok',
        text: `今月の収入（${yen(ctx.currentIncome)}）から${fixedNote}も ${yen(diff)} の余力があります。`
      });
    } else {
      lines.push({
        tone: 'danger',
        text: `今月の収入（${yen(ctx.currentIncome)}）に対して${ctx.fixedMonthlyTotal ? `予算＋定額積立（${yen(needed)}）が` : '予算が'} ${yen(-diff)} オーバー見込みです。`
      });
    }
  } else if (ctx.minIncome > 0) {
    if (needed <= ctx.minIncome) {
      lines.push({
        tone: 'ok',
        text: `収入がいちばん少ない月（${yen(ctx.minIncome)}）でも${fixedNote}収まる安心ラインです。`
      });
    } else if (needed <= ctx.avgIncome) {
      lines.push({
        tone: 'warn',
        text: `平均収入（${yen(ctx.avgIncome)}）なら収まりますが、最小収入の月（${yen(ctx.minIncome)}）は ${yen(needed - ctx.minIncome)} 不足する可能性があります。`
      });
    } else {
      lines.push({
        tone: 'danger',
        text: `平均収入（${yen(ctx.avgIncome)}）に対して${ctx.fixedMonthlyTotal ? `予算＋定額積立（${yen(needed)}）が` : '予算が'} ${yen(needed - ctx.avgIncome)} オーバー見込みです。`
      });
    }
  } else if (ctx.fixedMonthlyTotal > 0) {
    lines.push({
      tone: 'info',
      text: `この月の目標定額積立は合計 ${yen(ctx.fixedMonthlyTotal)} です。`
    });
  }

  const remDays = daysRemainingInMonth(ctx.targetMonth);
  if (remDays > 0) {
    if (ctx.targetMonth === monthValue()) {
      const rem = val - ctx.currentExpense;
      if (rem >= 0) {
        lines.push({
          tone: 'info',
          text: `残り${remDays}日：1日あたり約 ${yen(Math.floor(rem / remDays))} ペースで使えます。`
        });
      }
    } else {
      lines.push({
        tone: 'info',
        text: `1日あたり約 ${yen(Math.floor(val / remDays))} ペースの予算です。`
      });
    }
  }

  feedbackEl.innerHTML = lines.map(l => `<p class="${l.tone}">${escapeHtml(l.text)}</p>`).join('');
}

function renderBudgetGuide(targetMonth) {
  budgetGuideMonth = targetMonth;
  const ctx = budgetGuideContext(targetMonth);
  budgetGuideCtx = ctx;

  const statItems = [];
  if (ctx.incMonthCount > 0) {
    statItems.push({
      label: ctx.incMonthCount > 1 ? `直近${ctx.incMonthCount}か月収入（平均 / 最小）` : '直近の月収入',
      value: ctx.incMonthCount > 1 && ctx.minIncome !== ctx.avgIncome
        ? `${yen(ctx.avgIncome)} / 最小 ${yen(ctx.minIncome)}`
        : yen(ctx.avgIncome)
    });
  }
  if (ctx.currentIncome > 0) {
    statItems.push({
      label: `${formatMonth(targetMonth)}の収入`,
      value: yen(ctx.currentIncome)
    });
  }
  if (ctx.expMonthCount > 0) {
    statItems.push({
      label: ctx.expMonthCount > 1 ? `直近${ctx.expMonthCount}か月の平均支出` : '直近の月支出',
      value: yen(ctx.avgExpense)
    });
  }
  if (ctx.fixedMonthlyTotal > 0) {
    statItems.push({
      label: '目標の毎月定額合計',
      value: `${yen(ctx.fixedMonthlyTotal)}${ctx.fixedAlwaysTotal > 0 ? `（先取り ${yen(ctx.fixedAlwaysTotal)}）` : ''}`
    });
  }

  const statsEl = $('budgetGuideStats');
  statsEl.innerHTML = statItems.map(item => `<div class="budget-guide-stat"><span>${escapeHtml(item.label)}</span><b>${escapeHtml(item.value)}</b></div>`).join('');
  statsEl.hidden = statItems.length === 0;

  const presets = [];
  if (ctx.minIncome > 0) {
    const amt = Math.max(0, ctx.minIncome - ctx.fixedMonthlyTotal);
    presets.push({
      label: '堅実（最小収入基準）',
      amount: amt,
      note: ctx.fixedMonthlyTotal ? `最小収入 − 定額積立` : '収入が少ない月でも安心'
    });
  }
  if (ctx.avgIncome > 0 && ctx.avgIncome !== ctx.minIncome) {
    const amt = Math.max(0, ctx.avgIncome - ctx.fixedMonthlyTotal);
    presets.push({
      label: '標準（平均収入基準）',
      amount: amt,
      note: ctx.fixedMonthlyTotal ? `平均収入 − 定額積立` : `直近${ctx.incMonthCount}か月の平均収入`
    });
  }
  if (ctx.currentIncome > 0) {
    const amt = Math.max(0, ctx.currentIncome - ctx.fixedMonthlyTotal);
    presets.push({
      label: '今月の収入基準',
      amount: amt,
      note: ctx.fixedMonthlyTotal ? `今月収入 − 定額積立` : '入力済みの収入に合わせる'
    });
  }
  if (ctx.avgExpense > 0) {
    presets.push({
      label: '過去平均支出',
      amount: ctx.avgExpense,
      note: `直近${ctx.expMonthCount}か月の実績ペース`
    });
  }

  $('budgetPresetsTitle').hidden = presets.length === 0;
  $('budgetPresets').innerHTML = presets.map(p => `<button type="button" class="budget-preset" data-budget-amount="${p.amount}"><span>${escapeHtml(p.label)}</span><b>${yen(p.amount)}</b><small>${escapeHtml(p.note)}</small></button>`).join('');

  const isEmpty = statItems.length === 0 && presets.length === 0;
  $('budgetGuideEmpty').hidden = !isEmpty;

  renderBudgetFeedback();
}

function openMoneyDialog(openGuide = true) {
  const targetMonth = currentMonth();
  $('budgetMonthLabel').textContent = `${formatMonth(targetMonth)}の支出予算`;
  const currentBudget = budgetFor(targetMonth);
  $('monthlyBudgetInput').value = currentBudget || '';
  $('assetTotalInput').value = data.assets?.total || '';
  $('assetAsOfInput').value = data.assets?.asOf || dateValue();
  $('assetStartInput').value = data.assets?.startDate || `${targetMonth}-01`;
  renderBudgetGuide(targetMonth);
  setBudgetGuideOpen(openGuide);
  $('moneyDialog').showModal();
}

$('editBudget').onclick = () => openMoneyDialog(true);
$('editAssets').onclick = $('setupAssets').onclick = $('reserveSetupAssets').onclick = () => openMoneyDialog(false);
$('budgetGuideToggle').onclick = () => setBudgetGuideOpen($('budgetGuidePanel').hidden);
$('monthlyBudgetInput').addEventListener('input', renderBudgetFeedback);
$('budgetPresets').onclick = e => {
  const btn = e.target.closest('.budget-preset');
  if (!btn) return;
  $('monthlyBudgetInput').value = btn.dataset.budgetAmount;
  renderBudgetFeedback();
};

$('moneyForm').addEventListener('submit', e => {
  e.preventDefault();
  const targetMonth = currentMonth();
  const rawBudget = $('monthlyBudgetInput').value.trim();
  const budgetVal = rawBudget === '' ? 0 : Math.max(0, amountOf(rawBudget));
  if (!data.budgets || typeof data.budgets !== 'object') data.budgets = {};
  if (budgetVal > 0) {
    data.budgets[targetMonth] = budgetVal;
  } else if (targetMonth >= monthValue()) {
    data.budgets[targetMonth] = 0;
  } else {
    delete data.budgets[targetMonth];
  }
  if (targetMonth === monthValue()) {
    data.budget = budgetVal;
  }
  data.assets = {
    total: Number($('assetTotalInput').value) || 0,
    asOf: $('assetAsOfInput').value,
    startDate: $('assetStartInput').value
  };
  persist();
  $('moneyDialog').close();
  render();
});

$('settingsButton').onclick = () => {
  renderBackupStatus();
  $('settingsDialog').showModal();
};

$('exportButton').onclick = () => {
  data.lastBackupAt = Date.now();
  persist();
  renderBackupStatus();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `家計簿バックアップ-${dateValue()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};

$('importInput').onchange = e => {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      if (!Array.isArray(backup.transactions)) throw Error();
      data = normalizeData(backup);
      if (!data.lastBackupAt) data.lastBackupAt = Date.now();
      persist();
      applyTheme();
      $('settingsDialog').close();
      render();
      alert('バックアップを復元しました。');
    } catch {
      alert('有効なバックアップファイルではありません。');
    }
  };
  if (e.target.files[0]) reader.readAsText(e.target.files[0]);
  e.target.value = '';
};

$('clearData').onclick = () => {
  if (confirm('すべての明細・目標・設定を削除しますか？この操作は元に戻せません。')) {
    const theme = data.theme;
    const appearance = data.appearance;
    data = { ...initialData(), theme, appearance };
    persist();
    $('settingsDialog').close();
    render();
  }
};

$('refreshAppButton')?.addEventListener('click', async () => {
  const btn = $('refreshAppButton');
  if (btn) btn.textContent = '最新版を確認中...';
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.update().catch(() => {})));
    }
  } finally {
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  }
});

$('analyticsButton')?.addEventListener('click', () => setView('analysis'));
document.querySelectorAll('.bottom-nav button').forEach(button => button.onclick = () => setView(button.dataset.view));

if ('serviceWorker' in navigator) {
  let reloadingForSw = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloadingForSw) {
      reloadingForSw = true;
      window.location.reload();
    }
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
}

$('monthInput').value = monthValue();
render();
