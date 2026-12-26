const form = document.querySelector('main form');
const input = document.querySelector('#task');
const list = document.querySelector('ul');
const template = document.querySelector('#task-row');
const remaining = document.querySelector('#remaining');
const count = document.querySelector('#count');
const progress = document.querySelector('progress');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const pickDue = document.querySelector('#pick-due');
const dueDialog = document.querySelector('#due-dialog');
const dueDate = document.querySelector('#due-date');
const dueTime = document.querySelector('#due-time');
const historyDialog = document.querySelector('#history');
const search = document.querySelector('#search');
const storageKey = 'monkey-tasks-v1';
const tasks = loadTasks();
const rows = new Map();
let draftDue = '';
let editingTask = null;
let typingTimer;

function warnStorage() {
  const warning = document.querySelector('#storage-warning');
  warning.textContent = '無法存取瀏覽器儲存空間，新變更可能無法保留。';
  warning.hidden = false;
}

function loadTasks() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || [];
  } catch {
    warnStorage();
    return [];
  }
}

function record(task, type) {
  task.events.push({ type, at: Date.now(), due: task.due, done: task.done });
  try {
    localStorage.setItem(storageKey, JSON.stringify(tasks));
  } catch {
    warnStorage();
  }
}

function localDay(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatDue(due) {
  return due.replace('T', ' ').replaceAll('-', '/');
}

function showDue(task) {
  const button = rows.get(task).querySelector('.row-due');
  const due = task.due;
  const limit = due.length === 10 ? due + 'T23:59:59.999' : due;
  const late = !!due && !task.done && Date.now() > Date.parse(limit);
  button.classList.toggle('overdue', late);
  button.classList.toggle('scheduled', !!due && !late && !task.done);
  const caption = due ? (late ? '已逾期 ' : '') + formatDue(due) : '設定期限';
  button.querySelector('span').textContent = caption;
  button.setAttribute('aria-label', `「${task.text}」${caption}，編輯期限`);
}

function refreshDates() {
  document.querySelector('.date time').textContent = new Date().toLocaleDateString('zh-TW', {
    month: 'long', day: 'numeric', weekday: 'long'
  });
  rows.forEach((row, task) => showDue(task));
}

function openDeadline(task = null) {
  editingTask = task;
  const due = task ? task.due : draftDue;
  const [date, time] = due.split('T');
  dueDate.value = date;
  dueTime.value = time || '';
  document.querySelector('#due-title').textContent = task ? task.text : input.value.trim();
  document.querySelector('#clear-due').hidden = !due;
  dueDialog.showModal();
}

function saveDeadline(value) {
  if (editingTask && editingTask.due !== value) {
    editingTask.due = value;
    record(editingTask, value ? 'deadline' : 'cleared');
    showDue(editingTask);
  } else if (!editingTask) {
    draftDue = value;
    pickDue.querySelector('span').textContent = value ? formatDue(value) : '設定期限';
    pickDue.classList.toggle('scheduled', !!value);
  }
  dueDialog.close();
}

pickDue.addEventListener('click', () => openDeadline());
document.querySelectorAll('dialog .close').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
document.querySelectorAll('[data-days]').forEach(button => {
  button.addEventListener('click', () => {
    const day = new Date();
    day.setDate(day.getDate() + Number(button.dataset.days));
    dueDate.value = localDay(day);
  });
});
document.querySelector('#due-form').addEventListener('submit', event => {
  event.preventDefault();
  saveDeadline(dueDate.value + (dueTime.value ? 'T' + dueTime.value : ''));
});
document.querySelector('#clear-due').addEventListener('click', () => saveDeadline(''));

const captions = {
  added: '已新增', done: '已完成', reopened: '重新開啟', deleted: '已刪除',
  deadline: '更新期限', cleared: '移除期限', open: '未完成'
};

function renderHistory() {
  const filter = historyDialog.querySelector('[aria-pressed=true]').dataset.filter;
  const query = search.value.trim().toLowerCase();
  const entries = [];
  for (const task of tasks) {
    if (!task.text.toLowerCase().includes(query)) continue;
    const status = task.deleted ? 'deleted' : task.done ? 'done' : 'open';
    if (filter === 'all') {
      for (const event of task.events) entries.push({ task, event, type: event.type });
    } else if (status === filter) {
      entries.push({ task, event: task.events.at(-1), type: status });
    }
  }
  entries.reverse().sort((a, b) => b.event.at - a.event.at);
  const fragment = document.createDocumentFragment();
  for (const { task, event, type } of entries) {
    const item = document.createElement('li');
    const badge = document.createElement('span');
    badge.className = 'badge ' + type;
    badge.textContent = captions[type];
    const time = document.createElement('time');
    const date = new Date(event.at);
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleString('zh-TW', { hour12: false });
    const text = document.createElement('p');
    text.dir = 'auto';
    text.textContent = task.text;
    item.append(badge, time, text);
    const details = [];
    if (type === 'deleted') details.push(event.done ? '刪除前已完成' : '刪除前未完成');
    if (event.due) details.push('期限 ' + formatDue(event.due));
    if (details.length) {
      const info = document.createElement('p');
      info.className = 'hint';
      info.textContent = details.join(' · ');
      item.append(info);
    }
    fragment.append(item);
  }
  document.querySelector('#events').replaceChildren(fragment);
  document.querySelector('#events').scrollTop = 0;
  document.querySelector('#history-info').textContent = entries.length
    ? entries.length + (filter === 'all' ? ' 筆活動 · 最新紀錄在前' : ' 項待辦 · 顯示最後更新時間')
    : '沒有符合的紀錄';
}

const filters = historyDialog.querySelectorAll('[data-filter]');
function selectFilter(value) {
  filters.forEach(button => button.setAttribute('aria-pressed', button.dataset.filter === value));
  renderHistory();
}
filters.forEach(button => button.addEventListener('click', () => selectFilter(button.dataset.filter)));
search.addEventListener('input', renderHistory);
document.querySelector('#show-history').addEventListener('click', () => {
  search.value = '';
  selectFilter('all');
  historyDialog.showModal();
  search.focus();
});

function updateProgress() {
  const total = list.querySelectorAll('li:not(.removing)').length;
  const done = list.querySelectorAll('li:not(.removing) input:checked').length;
  remaining.textContent = total - done;
  count.textContent = `${done} / ${total}`;
  progress.max = total || 1;
  progress.value = done;
}

function stopTyping() {
  clearTimeout(typingTimer);
  form.classList.remove('typing');
}

const speechTimers = new WeakMap();

function say(row, message) {
  const bubble = row.querySelector('.speech');
  clearTimeout(speechTimers.get(row));
  bubble.textContent = message;
  if (message && !row.inert) {
    speechTimers.set(row, setTimeout(() => {
      bubble.textContent = '';
    }, 1650));
  }
}

function stopDrawing(row) {
  row.classList.remove('drawing');
  row.querySelector('.helper').getAnimations().forEach(animation => animation.cancel());
  row.querySelector('.ink').replaceChildren();
}

function drawCompletion(row, animate = false) {
  const celebrate = !row.inert && (animate || row.classList.contains('drawing'));
  stopDrawing(row);
  if (!row.querySelector('input').checked) {
    say(row, '');
    return;
  }
  const helper = row.querySelector('.helper');
  const ink = row.querySelector('.ink');
  const origin = ink.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(row.querySelector('.title'));
  const lines = [...range.getClientRects()].filter(rect => rect.width > 0);
  if (!lines.length) return;

  // The pencil tip is at (-7, 55) in the monkey's 64 by 64 viewBox.
  const bounds = helper.getBoundingClientRect();
  const tipX = bounds.left - origin.left - bounds.width * 7 / 64;
  const tipY = bounds.top - origin.top + bounds.height * 55 / 64;
  row.dataset.inkSize = origin.width + '/' + origin.height;
  const slide = (x, y) => `translate(${x - tipX}px, ${y - tipY}px)`;
  const frames = [{ transform: 'translate(0, 0)', offset: 0, easing: 'ease-in-out' }];
  const duration = Math.min(2350, 1050 + 340 * (lines.length - 1));
  const step = (duration - 490) / lines.length;
  const moving = animate && !reduceMotion.matches;

  // Use the same points and timing for the ink and the pencil, one line at a time.
  lines.forEach((rect, i) => {
    const left = rect.left - origin.left - 2;
    const mid = rect.top - origin.top + rect.height / 2;
    const start = 260 + i * step;
    const points = [1, -0.5, 0.6, -0.7, 0.1, -1].map((dy, j) => {
      const x = left + (rect.width + 4) * j / 5;
      const y = mid + dy;
      if (moving) frames.push({ transform: slide(x, y), offset: (start + step * .85 * j / 5) / duration });
      return `${x},${y}`;
    });
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M' + points.join(' L'));
    path.setAttribute('pathLength', '1');
    ink.append(path);
    if (moving) {
      path.style.strokeDasharray = '1';
      path.animate([{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }],
        { delay: start, duration: step * .85, fill: 'backwards' });
    }
  });
  if (moving) {
    row.classList.add('drawing');
    frames.push({ transform: 'translate(0, -6px) rotate(8deg)', offset: .94 },
      { transform: 'translate(0, 0)', offset: 1 });
    const motion = helper.animate(frames, { duration });
    motion.onfinish = () => {
      row.classList.remove('drawing');
      if (!row.inert && row.querySelector('input').checked) say(row, 'yeee kelar');
    };
  } else if (celebrate) {
    say(row, 'yeee kelar');
  }
}

const resizeObserver = new ResizeObserver(entries => {
  for (const { target } of entries) {
    const row = target.closest('li');
    const { width, height } = row.querySelector('.ink').getBoundingClientRect();
    if (!row.inert && row.querySelector('input').checked && row.dataset.inkSize !== width + '/' + height) {
      drawCompletion(row);
    }
  }
});

async function removeTask(row, task) {
  if (row.inert) return;
  if (row.contains(document.activeElement)) {
    const active = [...rows.values()];
    const index = active.indexOf(row);
    const neighbor = active[index + 1] || active[index - 1];
    (neighbor?.querySelector('.delete') || input).focus({ preventScroll: true });
  }
  resizeObserver.unobserve(row.querySelector('.task-line'));
  row.inert = true;
  if (row.classList.contains('drawing')) drawCompletion(row);
  rows.delete(task);
  task.deleted = true;
  record(task, 'deleted');
  row.classList.add('removing');
  say(row, 'bye bye');
  updateProgress();

  await new Promise(resolve => setTimeout(resolve, 1100));
  say(row, '');
  if (!reduceMotion.matches) {
    const exit = row.animate([
      { height: row.offsetHeight + 'px', opacity: 1, transform: 'translateX(0)' },
      { height: '0px', opacity: 0, transform: 'translateX(16px)' }
    ], { duration: 310, easing: 'ease-in-out', fill: 'both' });
    await exit.finished.catch(() => {});
  }
  row.remove();
}

function renderTask(task, animate = false) {
  const row = template.content.firstElementChild.cloneNode(true);
  const removeButton = row.querySelector('.delete');
  const checkbox = row.querySelector('input');
  row.querySelector('.title').textContent = task.text;
  checkbox.checked = task.done;
  checkbox.addEventListener('change', () => {
    task.done = checkbox.checked;
    record(task, task.done ? 'done' : 'reopened');
    showDue(task);
    updateProgress();
    drawCompletion(row, true);
  });
  row.querySelector('.row-due').addEventListener('click', () => openDeadline(task));
  removeButton.setAttribute('aria-label', `刪除「${task.text}」`);
  removeButton.addEventListener('click', () => removeTask(row, task));
  rows.set(task, row);
  showDue(task);
  list.append(row);
  resizeObserver.observe(row.querySelector('.task-line'));
  if (animate && !reduceMotion.matches) {
    row.animate([
      { height: '0px', opacity: 0, transform: 'translateY(-12px)' },
      { height: row.offsetHeight + 'px', opacity: 1, transform: 'translateY(0)' }
    ], { duration: 360, easing: 'cubic-bezier(.2,.8,.3,1)' });
    form.querySelector('.typist').animate([
      { scale: '1' }, { scale: '1.14', rotate: '-10deg' }, { scale: '1' }
    ], { duration: 320, easing: 'ease-out' });
  }
}

input.addEventListener('input', () => {
  input.setCustomValidity('');
  clearTimeout(typingTimer);
  form.classList.add('typing');
  typingTimer = setTimeout(stopTyping, 550);
});
input.addEventListener('blur', stopTyping);

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) {
    input.setCustomValidity('請輸入待辦事項，不能只有空白。');
    input.reportValidity();
    return;
  }
  stopTyping();
  const task = { text, due: draftDue, done: false, deleted: false, events: [] };
  tasks.push(task);
  record(task, 'added');
  renderTask(task, true);
  updateProgress();
  draftDue = '';
  pickDue.classList.remove('scheduled');
  pickDue.querySelector('span').textContent = '設定期限';
  input.value = '';
  input.focus();
});

for (const task of tasks) {
  if (!task.deleted) renderTask(task);
}
updateProgress();
refreshDates();
setInterval(refreshDates, 30000);
window.addEventListener('focus', refreshDates);
