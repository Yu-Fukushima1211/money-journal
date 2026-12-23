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
    lastBackupAt: 0
  };
}

function normalizeData(saved) {
  const initial = initialData();
  if (!saved || typeof saved !== 'object') return initial;
  const raw = Array.isArray(saved.goals)
    ? saved.goals
    : (saved.goal?.target
      ? [{ id: 'legacy-goal', type: 'save', name: saved.goal.name || '貯金目標', target: saved.goal.target, startDate: dateValue(), deadline: saved.goal.deadline || '' }]
      : []);
  const goals = raw.map(g => ({
    ...g,
    type: g.type === 'purchase' ? 'save' : (g.type || 'save'),
    initialAmount: Number(g.initialAmount) || 0,
    priority: g.priority || 'normal'
  }));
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

function applyTheme() {
  document.body.dataset.theme = data.theme || 'blue';
  document.querySelectorAll('.theme-choice').forEach(b => b.classList.toggle('active', b.dataset.themeChoice === document.body.dataset.theme));
}

const themePicker = document.createElement('div');
themePicker.className = 'theme-picker';
themePicker.innerHTML = '<p>アクセントカラー</p><div class="theme-options"><button class="theme-choice" data-theme-choice="blue" aria-label="ブルー"></button><button class="theme-choice" data-theme-choice="green" aria-label="グリーン"></button><button class="theme-choice" data-theme-choice="purple" aria-label="パープル"></button><button class="theme-choice" data-theme-choice="orange" aria-label="オレンジ"></button></div>';
$('settingsDialog').querySelector('.settings-note').after(themePicker);
themePicker.onclick = e => {
  const choice = e.target.closest('.theme-choice');
  if (!choice) return;
  data.theme = choice.dataset.themeChoice;
  persist();
  applyTheme();
};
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
function iconFor(category) { return Object.values(categories).flat().find(([name]) => name === category)?.[1] || '◌'; }
function netOf(items) { return items.reduce((sum, t) => sum + (t.type === 'income' ? amountOf(t.amount) : -amountOf(t.amount)), 0); }

function budgetFor(month) {
  if (data.budgets && Object.prototype.hasOwnProperty.call(data.budgets, month)) {
    return Math.max(0, amountOf(data.budgets[month]));
  }
  return month >= monthValue() ? Math.max(0, amountOf(data.budget)) : 0;
}

const priorityLabels = { highest: '最優先', high: '高', normal: '通常', low: '低' };
const priorityOrder = { highest: 0, high: 1, normal: 2, low: 3 };

function monthStats(month, transactions = data.transactions) {
  const records = transactions.filter(t => String(t.date || '').startsWith(month));
  const income = records.filter(t => t.type === 'income').reduce((sum, t) => sum + amountOf(t.amount), 0);
  const expense = records.filter(t => t.type === 'expense').reduce((sum, t) => sum + amountOf(t.amount), 0);
  return { records, income, expense, balance: income - expense };
}

function goalTarget(goal, transactions = data.transactions) {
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

function goalAllocationMap(transactions = data.transactions, ignoredSpentTxId = null) {
  const goals = data.goals.filter(goal => !goal.spentTransactionId || (ignoredSpentTxId && goal.spentTransactionId === ignoredSpentTxId));
  const progress = new Map(goals.map(goal => [goal.id, Math.max(0, amountOf(goal.initialAmount))]));
  const ordered = [...goals].sort(goalSort);
  const months = [...new Set(transactions.map(t => String(t.date || '').slice(0, 7)).filter(Boolean))].sort();
  months.forEach(month => {
    let remaining = Math.max(0, monthStats(month, transactions).balance);
    if (!remaining) return;
    ordered.forEach(goal => {
      if (!remaining || month < String(goal.startDate || '0000-01-01').slice(0, 7) || (goal.deadline && month > goal.deadline.slice(0, 7))) return;
      const source = transactions.find(t => t.id === goal.sourceTransactionId);
      const sourceMonth = goal.sourceMonth || (source?.date || '').slice(0, 7);
      if (goal.type === 'restore' && sourceMonth && month <= sourceMonth) return;
      const target = goalTarget(goal, transactions);
      const current = progress.get(goal.id) || 0;
      const add = Math.min(remaining, Math.max(0, target - current));
      progress.set(goal.id, current + add);
      remaining -= add;
    });
  });
  return progress;
}

function goalProgress(goal, transactions = data.transactions, ignoredSpentTxId = null) {
  return goalAllocationMap(transactions, ignoredSpentTxId).get(goal.id) || 0;
}

function unlinkGoalTransaction(txId) {
  if (!txId) return;
  data.goals.forEach(g => {
    if (g.spentTransactionId === txId) g.spentTransactionId = null;
  });
  data.goals = data.goals.filter(g => g.sourceTransactionId !== txId);
}

function renderGoals() {
  const container = $('goalList');
  const allocation = goalAllocationMap();
  const goals = [...data.goals].sort((a, b) => (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2) || String(a.deadline || '').localeCompare(String(b.deadline || '')));
  container.innerHTML = goals.map(goal => {
    const progress = allocation.get(goal.id) || 0;
    const target = goalTarget(goal);
    const spent = goal.spentTransactionId;
    const status = spent ? '支出済み' : goal.type === 'restore' ? '回復中' : '積立中';
    const ratio = target ? Math.min(100, progress / target * 100) : 0;
    return `<article class="goal-item" data-goal-card="${goal.id}"><div><strong>${escapeHtml(goal.name)}</strong><div class="goal-actions"><button class="priority-button" data-goal-id="${goal.id}">優先度：${priorityLabels[goal.priority] || '通常'} ▾</button><button class="goal-edit-button" data-edit-goal-id="${goal.id}" aria-label="${escapeHtml(goal.name)}を編集">編集</button><button class="goal-delete-button" data-delete-goal-id="${goal.id}" aria-label="${escapeHtml(goal.name)}を削除">削除</button></div></div><span>${status}${goal.deadline ? ` · ${goal.deadline.replaceAll('-', '/')}まで` : ''}</span><b>${yen(Math.min(target, progress))} <small>/ ${yen(target)}</small></b><div class="progress-track"><i style="width:${ratio}%"></i></div></article>`;
  }).join('');
  $('goalEmpty').hidden = data.goals.length > 0;
}

function assetStats() {
  const a = data.assets || {};
  if (!a.total || !a.asOf || !a.startDate) return null;
  const historical = data.transactions.filter(t => t.date >= a.startDate && t.date <= a.asOf);
  const future = data.transactions.filter(t => t.date > a.asOf);
  const change = netOf(historical);
  return { current: Number(a.total) + netOf(future), opening: Number(a.total) - change, change, a };
}

function renderAssetTrend() {
  const stats = assetStats();
  if (!stats) {
    $('assetTrendLine').setAttribute('d', '');
    $('assetTrendArea').setAttribute('d', '');
    $('assetTrendPeriod').textContent = '資産を設定すると表示されます';
    ['assetTrendStart', 'assetTrendMiddle', 'assetTrendEnd'].forEach(id => $(id).textContent = '—');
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
  const points = values.map((v, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, values.length - 1) * 320).toFixed(1)} ${(112 - (v.value - min) / spread * 94).toFixed(1)}`).join(' ');
  const tick = v => {
    if (v.date.length === 4) return `${v.date}年`;
    const [y, m, d] = v.date.split('-');
    return d ? `${Number(m)}/${Number(d)}` : `${Number(m)}月`;
  };
  $('assetTrendLine').setAttribute('d', points);
  $('assetTrendArea').setAttribute('d', `${points} L320 130 L0 130 Z`);
  $('assetTrendPeriod').textContent = `${values[0].date.replaceAll('-', '/')} 〜 ${values.at(-1).date.replaceAll('-', '/')}`;
  $('assetTrendStart').textContent = tick(values[0]);
  $('assetTrendMiddle').textContent = tick(values[Math.floor((values.length - 1) / 2)]);
  $('assetTrendEnd').textContent = tick(values.at(-1));
  document.querySelectorAll('#assetRangeControl button').forEach(b => b.classList.toggle('active', b.dataset.range === String(assetRange)));
}

function renderAssets() {
  const stats = assetStats();
  const allocation = goalAllocationMap();
  const reserved = data.goals
    .filter(g => g.type === 'save' && !g.spentTransactionId)
    .reduce((sum, g) => sum + Math.min(goalTarget(g), allocation.get(g.id) || 0), 0);
  $('assetCurrentValue').textContent = stats ? yen(stats.current) : '未設定';
  $('assetCurrentNote').textContent = stats ? `${stats.a.asOf.replaceAll('-', '/')}時点の実残高を基準にしています` : '最初に現在の資産を入力してください';
  $('assetOpeningValue').textContent = stats ? yen(stats.opening) : '—';
  $('assetOpeningNote').textContent = stats ? `${stats.a.startDate.replaceAll('-', '/')}時点（自動計算）` : '開始日を設定すると計算されます';
  $('assetChangeValue').textContent = stats ? `${stats.change >= 0 ? '+' : ''}${yen(stats.change)}` : '—';
  $('assetChangeNote').textContent = stats ? '開始日から基準日までの収入 − 支出' : '収入 − 支出';
  $('assetReservedValue').textContent = stats ? yen(reserved) : '—';
  $('assetAvailableValue').textContent = stats ? yen(stats.current - reserved) : '—';
  renderAssetTrend();
}

function monthAfterStart(month) {
  const [year, number] = month.split('-').map(Number);
  const next = new Date(year, number, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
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
  $('monthlyAnalysisList').innerHTML = months.slice(0, 6).map(month => {
    const stats = monthStats(month);
    return `<button class="monthly-analysis-item ${month === analysisMonth ? 'active' : ''}" data-analysis-month="${month}"><span>${formatMonth(month)}</span><b class="${stats.balance < 0 ? 'negative' : ''}">${stats.balance >= 0 ? '+' : ''}${yen(stats.balance)}</b></button>`;
  }).join('');
  $('analysisExpense').textContent = yen(expense);
  $('analysisBudget').textContent = budget
    ? `予算 ${yen(budget)} · ${expense > budget ? yen(expense - budget) + ' オーバー' : '残り ' + yen(budget - expense)}`
    : (analysisMonth >= monthValue() ? '予算を設定すると比較できます' : 'この月の予算記録はありません');
  $('analysisBudgetProgress').style.width = budget ? `${Math.min(100, expense / budget * 100)}%` : '0%';
  $('analysisTotal').textContent = expense ? `合計 ${yen(expense)}` : '—';
  $('categoryAnalysis').innerHTML = entries.length
    ? entries.map(([name, amount]) => `<article><div><span>${iconFor(name)} ${escapeHtml(name)}</span><small>${Math.round(amount / expense * 100)}%</small></div><b>${yen(amount)}</b></article>`).join('')
    : '<p class="goal-note">この月の支出を入力すると、カテゴリ別に表示されます。</p>';
  const largest = [...expenses].sort((a, b) => amountOf(b.amount) - amountOf(a.amount)).slice(0, 5);
  $('largeExpenses').innerHTML = largest.length
    ? largest.map(t => `<article><div><span>${escapeHtml(t.memo) || escapeHtml(t.category)}</span><small>${escapeHtml(t.category)} · ${t.date.replaceAll('-', '/')}</small></div><b>${yen(t.amount)}</b></article>`).join('')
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
  $('budgetValue').textContent = budget ? `${yen(expense)} / ${yen(budget)}` : '未設定';
  $('budgetNote').textContent = budget
    ? (budget - expense >= 0 ? `残り ${yen(budget - expense)}` : `${yen(expense - budget)} オーバー`)
    : '支出の上限を決めましょう';

  const stats = assetStats();
  $('assetValue').textContent = stats ? yen(stats.current) : '未入力';
  $('assetNote').textContent = stats ? `${stats.a.asOf.replaceAll('-', '/')} 時点` : '収支とは別に管理します';

  renderAssets();
  renderAnalysis();
  renderBackupStatus();

  const expenses = list.filter(t => t.type === 'expense');
  const totalByCategory = {};
  expenses.forEach(t => totalByCategory[t.category] = (totalByCategory[t.category] || 0) + amountOf(t.amount));
  const top = Object.entries(totalByCategory).sort((a, b) => b[1] - a[1])[0];
  $('topCategory').textContent = top?.[0] || '—';
  $('topCategoryAmount').textContent = yen(top?.[1] || 0);
  $('transactionCount').textContent = `${list.length}件`;

  renderGoals();

  const visible = filter === 'all' ? list : list.filter(t => t.type === filter);
  const container = $('transactionList');
  container.innerHTML = visible
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .map(t => `<article class="transaction" data-id="${t.id}"><span class="category-icon">${iconFor(t.category)}</span><div class="transaction-info"><strong>${escapeHtml(t.memo) || escapeHtml(t.category)}</strong><span>${escapeHtml(t.category)} · ${new Date(t.date + 'T00:00:00').toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}</span></div><span class="transaction-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${yen(t.amount)}</span></article>`)
    .join('');
  $('emptyState').hidden = visible.length > 0;
  $('filterButton').textContent = (filter === 'all' ? 'すべて' : filter === 'income' ? '収入' : '支出') + ' ▾';
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}

function openTransaction(transaction) {
  const editing = !!transaction;
  $('transactionDialogTitle').textContent = editing ? '明細を編集' : '明細を追加';
  $('transactionId').value = transaction?.id || '';
  selectedType = transaction?.type || 'expense';
  $('amount').value = transaction?.amount || '';
  $('transactionDate').value = transaction?.date || dateValue();
  $('memo').value = transaction?.memo || '';
  $('newCategoryName').value = '';
  $('goalLink').innerHTML = '<option value="">目標に紐付けない</option>' + data.goals
    .filter(g => g.type === 'save' && (!g.spentTransactionId || g.spentTransactionId === transaction?.id))
    .map(g => `<option value="${g.id}" ${g.id === transaction?.goalId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`)
    .join('');
  setType(selectedType, transaction?.category);
  $('deleteTransaction').hidden = !editing;
  $('transactionDialog').showModal();
}

function openGoalDialog(goal = null, preset = null) {
  const dialog = $('goalDialog');
  const editing = !!goal;
  dialog.dataset.sourceMonth = preset?.sourceMonth ?? goal?.sourceMonth ?? '';
  dialog.querySelector('.modal-header h2').textContent = preset?.title || (editing ? '目標を編集' : '目標を追加');
  $('goalId').value = goal?.id || '';
  $('goalTypeInput').value = preset?.type || goal?.type || 'save';
  $('goalNameInput').value = preset?.name ?? goal?.name ?? '';
  $('goalTargetInput').value = preset?.target ?? (goal ? goalTarget(goal) : '');
  $('goalInitialInput').value = goal ? (goal.initialAmount || '') : '';
  $('goalPriorityInput').value = goal?.priority || 'normal';
  $('goalStartInput').value = preset?.startDate || goal?.startDate || dateValue();
  $('goalDeadlineInput').value = goal?.deadline || '';
  dialog.showModal();
}

function setType(type, selectedCategory) {
  selectedType = type;
  document.querySelectorAll('.type-switch button').forEach(b => b.classList.toggle('selected', b.dataset.type === type));
  categoryOptions(type, selectedCategory);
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
  const tx = {
    id: id || crypto.randomUUID(),
    type: selectedType,
    amount,
    category,
    date: $('transactionDate').value,
    memo: $('memo').value.trim(),
    goalId: selectedType === 'expense' ? ($('goalLink').value || null) : null,
    createdAt: existingTx ? existingTx.createdAt : Date.now()
  };

  const prevGoal = id ? data.goals.find(g => g.spentTransactionId === id) : null;
  if (prevGoal && (tx.type !== 'expense' || tx.goalId !== prevGoal.id)) {
    unlinkGoalTransaction(id);
  }

  const transactionsWithoutCurrent = id ? data.transactions.filter(t => t.id !== id) : data.transactions;
  const goal = tx.goalId ? data.goals.find(g => g.id === tx.goalId) : null;
  const progressBefore = goal ? goalProgress(goal, transactionsWithoutCurrent, id || null) : 0;

  if (id) data.transactions = data.transactions.map(t => t.id === id ? tx : t);
  else data.transactions.push(tx);

  if (goal?.type === 'save' && tx.type === 'expense' && (!goal.spentTransactionId || goal.spentTransactionId === tx.id)) {
    const shortfall = Math.max(0, tx.amount - progressBefore);
    goal.spentTransactionId = tx.id;
    const existingRestore = data.goals.find(g => g.sourceTransactionId === tx.id);
    if (shortfall > 0) {
      if (existingRestore) {
        existingRestore.target = shortfall;
        existingRestore.startDate = tx.date;
        existingRestore.customTarget = true;
      } else {
        data.goals.push({
          id: crypto.randomUUID(),
          type: 'restore',
          name: `${goal.name}の不足分を回復`,
          target: shortfall,
          initialAmount: 0,
          priority: goal.priority,
          startDate: tx.date,
          deadline: goal.deadline || '',
          sourceTransactionId: tx.id,
          customTarget: true
        });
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

$('addGoal').onclick = () => openGoalDialog();

$('goalForm').addEventListener('submit', e => {
  e.preventDefault();
  const dialog = $('goalDialog');
  const editId = $('goalId').value;
  const sourceMonth = dialog.dataset.sourceMonth || '';
  const type = $('goalTypeInput').value;
  const name = $('goalNameInput').value.trim() || '新しい目標';
  const target = Number($('goalTargetInput').value);
  const initialAmount = Number($('goalInitialInput').value) || 0;
  const priority = $('goalPriorityInput').value;
  const startDate = $('goalStartInput').value;
  const deadline = $('goalDeadlineInput').value;

  if (editId) {
    const existing = data.goals.find(g => g.id === editId);
    if (existing) {
      const autoDeficit = existing.sourceMonth ? Math.max(0, -monthStats(existing.sourceMonth).balance) : null;
      existing.type = type;
      existing.name = name;
      existing.target = target;
      existing.initialAmount = initialAmount;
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
    data.goals.push({
      id: crypto.randomUUID(),
      type,
      name,
      target,
      initialAmount,
      priority,
      startDate,
      deadline,
      sourceMonth
    });
  }
  dialog.dataset.sourceMonth = '';
  $('goalId').value = '';
  persist();
  dialog.close();
  render();
});

$('goalList').onclick = e => {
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
    data.transactions.forEach(t => { if (t.goalId === goal.id) t.goalId = null; });
    persist();
    render();
  }
};

$('analysisMonthSelect').onchange = e => { analysisMonth = e.target.value; renderAnalysis(); };
$('monthlyAnalysisList').onclick = e => {
  const button = e.target.closest('[data-analysis-month]');
  if (!button) return;
  analysisMonth = button.dataset.analysisMonth;
  renderAnalysis();
};

$('addDeficitRecovery').onclick = () => {
  const stats = monthStats(analysisMonth);
  if (stats.balance >= 0) return;
  openGoalDialog(null, {
    title: '赤字を回復する目標',
    type: 'restore',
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

$('editBudget').onclick = $('editAssets').onclick = $('setupAssets').onclick = () => {
  const targetMonth = currentMonth();
  $('budgetMonthLabel').textContent = `${formatMonth(targetMonth)}の支出予算`;
  const currentBudget = budgetFor(targetMonth);
  $('monthlyBudgetInput').value = currentBudget || '';
  $('assetTotalInput').value = data.assets?.total || '';
  $('assetAsOfInput').value = data.assets?.asOf || dateValue();
  $('assetStartInput').value = data.assets?.startDate || `${targetMonth}-01`;
  $('moneyDialog').showModal();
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
    data = { ...initialData(), theme };
    persist();
    $('settingsDialog').close();
    render();
  }
};

$('analyticsButton')?.addEventListener('click', () => setView('analysis'));
document.querySelectorAll('.bottom-nav button').forEach(button => button.onclick = () => setView(button.dataset.view));
$('monthInput').value = monthValue();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
