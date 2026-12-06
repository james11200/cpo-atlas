import { parts, sources, evidenceNames, progressNames, stockListings, taiwanMilestones } from './data.js';
import { mountOpticalGuide } from './optical-guide.js';

const $ = selector => document.querySelector(selector);
const iconPaths = {
  stack: '<path d="m12 3 8.5 5L12 13 3.5 8 12 3Z"/><path d="m4 12 8 4.5 8-4.5M4 16l8 4.5 8-4.5"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.6 8-4.6m-8 4.6V21"/>',
  book: '<path d="M12 6c-2.5-2.4-5.5-2.7-9-1.4v13.2c3.5-1.3 6.5-1 9 1.4 2.5-2.4 5.5-2.7 9-1.4V4.6C17.5 3.3 14.5 3.6 12 6Zm0 0v13"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16m3-11h1m-1 4h1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  focus: '<path d="M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4"/><circle cx="12" cy="12" r="3"/>',
  mouse: '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 6v4"/>',
  layers: '<path d="m3 7 9-4 9 4-9 4-9-4Zm0 5 9 4 9-4M3 17l9 4 9-4"/>',
  scan: '<path d="M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4M3 12h18"/><path d="M8 9v6m8-6v6"/>',
  route: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.9"/><path d="m15 15 4.5 4.5"/>',
  link: '<path d="m10 13 4-4m-6 6-1 1a3 3 0 0 0 4.2 4.2l4-4a3 3 0 0 0 0-4.2m-6 0a3 3 0 0 1 0-4.2l4-4a3 3 0 0 1 4.2 4.2l-1 1"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
}

document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });

let selected = parts[0];
let variant = 'linear';
let model;
let category = '';
let lastProjection;
const stage = $('#stage');
const panel = $('#panel-content');
const spread = $('#spread');
const vendorCard = $('#model-vendors');
const vendorTitle = $('#model-vendors-title');
const vendorList = $('#model-vendors-list');
let vendorTrigger;
const orderedParts = ['asic', 'substrate', 'pic', 'eic', 'coupler', 'rcp', 'fau', 'fiber', 'els'];
const byId = new Map(parts.map(part => [part.id, part]));
const highlight = part => `--part-color:${part.color}`;
const legiblePart = part => `${part.short} · ${part.name}`;

function evidence(type) {
  return `<span class="evidence ${type}">${evidenceNames[type]}</span>`;
}

function linkedSource(source, content, className = '') {
  const [title, url] = sources[source];
  return `<a class="${className}" href="${url}" target="_blank" rel="noopener noreferrer" title="${title}">${content}</a>`;
}

function companyName(company) {
  const listing = stockListings[company];
  return `<span class="vendor-name">${company}</span>${listing ? ` <span class="stock-code" title="股票代號">${listing}</span>` : ''}`;
}

function progressBadge({ stage, label = progressNames[stage] }) {
  return `<span class="progress-badge ${stage}">${label}</span>`;
}

function progressDetails(progress) {
  if (!progress) return '';
  const { date, source, note } = progress;
  const dateLabel = `<time datetime="${date}">${date}</time>`;
  const reference = linkedSource(source, `${dateLabel} 來源`, 'progress-source');
  return `<div class="vendor-progress">
    <div class="progress-meta">${progressBadge(progress)}${reference}</div>
    <p class="progress-note">${note}</p>
  </div>`;
}

function renderPanel() {
  const isMatrix = selected.alternate && variant === 'matrix';
  const detail = isMatrix ? selected.alternate : selected.detail;
  const matching = selected.vendors.filter(vendor => !vendor.variant || vendor.variant === variant);
  const vendors = matching.filter(vendor => !vendor.relation);
  const related = matching.filter(vendor => vendor.relation);
  const description = isMatrix ? '以 4 × 10 二維孔陣列容納光纖。示意中以 45° 反射面折轉光路，微透鏡調整光束，讓可拆介面更容易對準晶片。' : selected.description;
  const vendorRow = vendor => `<div class="vendor-entry">
    ${linkedSource(vendor.source, `
      <span>${companyName(vendor.company)}</span>${evidence(vendor.evidence)}
      <span class="vendor-role">${vendor.role}</span>`, 'vendor-row')}
    ${progressDetails(vendor.progress)}
  </div>`;
  const vendorRows = [
    selected.vendorNote ? `<p class="vendor-note">${selected.vendorNote}</p>` : '',
    ...vendors.map(vendorRow),
    ...related.map(vendor => `<div class="vendor-related"><p class="vendor-group-title">${vendor.relation}</p>${vendorRow(vendor)}</div>`)
  ].join('');
  $('#component-index').textContent = `${String(orderedParts.indexOf(selected.id) + 1).padStart(2, '0')} / ${parts.length}`;
  panel.innerHTML = `
    <div class="variant-chip" style="${highlight(selected)}"><i></i>${selected.short} · ${selected.category}</div>
    <h3>${selected.name}</h3>
    <div class="english">${selected.english}</div>
    <p class="part-description">${description}</p>
    <div class="specs">${detail.map(info => `<span>${info}</span>`).join('')}</div>
    <div class="panel-divider"></div>
    <div class="list-title">對應廠商 <span>${matching.length} 家</span></div>
    <div class="vendor-list">${vendorRows}</div>`;
  if (!vendorCard.hidden) {
    vendorCard.style.setProperty('--part-color', selected.color);
    vendorTitle.textContent = legiblePart(selected);
    $('#model-vendors-count').textContent = `${matching.length} 家`;
    vendorList.innerHTML = vendorRows;
    vendorList.scrollTop = 0;
  }
}

function selectPart(id) {
  selected = byId.get(id);
  document.querySelectorAll('[data-part-select]').forEach(button => {
    const active = button.dataset.partSelect === id;
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-expanded', String(active && !vendorCard.hidden));
  });
  renderPanel();
  $('.mobile-inspector').firstChild.textContent = `查看${selected.name} `;
  model?.select(id, selected.color);
  if (lastProjection) projectCallouts(...lastProjection);
}

function showVendors(id, trigger = stage, fromKeyboard = false) {
  vendorTrigger = trigger;
  vendorCard.hidden = false;
  selectPart(id);
  if (fromKeyboard) vendorTitle.focus({ preventScroll: true });
}

function closeVendors() {
  if (vendorCard.hidden) return;
  const focusWasInCard = vendorCard.contains(document.activeElement);
  vendorCard.hidden = true;
  document.querySelectorAll('[data-part-select][aria-expanded="true"]').forEach(button => {
    button.setAttribute('aria-expanded', 'false');
  });
  if (focusWasInCard) {
    const focusTarget = vendorTrigger.getClientRects().length ? vendorTrigger : stage;
    focusTarget.focus({ preventScroll: true });
  }
}

$('#close-model-vendors').addEventListener('click', closeVendors);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeVendors();
});

const defaultCallouts = new Set(['asic', 'eic', 'rcp', 'fau', 'pic', 'fiber', 'els']);
const leftCallouts = new Set(['asic', 'eic', 'rcp', 'substrate']);
const callouts = new Map();
for (const part of parts) {
  const node = document.createElement('div');
  const left = leftCallouts.has(part.id);
  node.className = `callout ${left ? 'left' : 'right'}`;
  node.style.setProperty('--part-color', part.color);
  node.innerHTML = `<i class="callout-line"></i><button type="button" class="callout-label" data-part-select="${part.id}" title="${legiblePart(part)}" aria-label="${legiblePart(part)}" aria-controls="model-vendors"><i></i>${part.short}</button>`;
  node.hidden = true;
  $('#callouts').append(node);
  callouts.set(part.id, { node, left });
}

function projectCallouts(points, width, height) {
  lastProjection = [points, width, height];
  if (!vendorCard.hidden) {
    const [x, y] = points.get(selected.id);
    vendorCard.dataset.side = x < width / 2 ? 'right' : 'left';
    vendorCard.dataset.vertical = y < height / 2 ? 'bottom' : 'top';
  }
  const compact = width < 510;
  const keep = compact ? new Set(['asic', 'fau', 'pic']) : defaultCallouts;
  const columns = [[], []];
  for (const [id, { node, left }] of callouts) {
    const [x, y] = points.get(id);
    node.hidden = !(keep.has(id) || id === selected.id) || x < 9 || x > width - 9 || y < 13 || y > height - 17;
    if (node.hidden) continue;
    const labelWidth = node.querySelector('button').offsetWidth;
    const shift = compact ? 35 : 59;
    const offset = left ? Math.min(shift + labelWidth, x - 7) : Math.min(shift, width - x - labelWidth - 7);
    if (offset < (left ? labelWidth + 8 : 9)) {
      node.hidden = true;
      continue;
    }
    const bias = id === 'eic' ? 11 : id === 'fiber' ? -12 : id === 'fau' ? -22 : 0;
    columns[left ? 0 : 1].push({ node, left, x, y, offset, labelWidth, labelY: Math.min(height - 51, Math.max(43, y + bias)) });
  }
  for (const column of columns) {
    column.sort((a, b) => a.labelY - b.labelY);
    for (let index = 1; index < column.length; index++) {
      column[index].labelY = Math.max(column[index].labelY, column[index - 1].labelY + 31);
    }
    for (let index = column.length - 1; index >= 0; index--) {
      const label = column[index];
      label.labelY = Math.min(label.labelY, index === column.length - 1 ? height - 52 : column[index + 1].labelY - 31);
      const horizontal = label.left ? label.offset - label.labelWidth : label.offset;
      const vertical = label.labelY - label.y;
      label.node.style.left = `${label.x}px`;
      label.node.style.top = `${label.y}px`;
      label.node.style.setProperty('--offset', `${label.offset}px`);
      label.node.style.setProperty('--label-y', `${vertical}px`);
      label.node.style.setProperty('--leader', `${Math.hypot(horizontal, vertical)}px`);
      label.node.style.setProperty('--tilt', `${Math.atan2(label.left ? -vertical : vertical, horizontal)}rad`);
    }
  }
}

$('#part-picker').innerHTML = orderedParts.map(id => {
  const part = byId.get(id);
  return `<button type="button" class="part-chip" style="${highlight(part)}" data-part-select="${id}" title="${legiblePart(part)}" aria-label="${legiblePart(part)}" aria-controls="model-vendors"><i></i>${part.short}</button>`;
}).join('');

document.querySelectorAll('[data-part-select]').forEach(button => {
  button.addEventListener('click', event => showVendors(button.dataset.partSelect, button, event.detail === 0));
});

const switchVariant = next => {
  variant = next;
  document.querySelectorAll('[data-variant]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.variant === next)));
  model?.variant(next);
  if (selected.id === 'fau') renderPanel();
};

document.querySelectorAll('[data-variant]').forEach(button => {
  button.addEventListener('click', () => switchVariant(button.dataset.variant));
});

function applySpread() {
  spread.style.setProperty('--spread', `${spread.value}%`);
  $('#spread-value').value = `${spread.value}%`;
  model?.spread(Number(spread.value));
}
spread.addEventListener('input', applySpread);

const lightLegend = document.createElement('div');
lightLegend.className = 'light-legend';
lightLegend.innerHTML = '<span>Tx 發射</span><span>Rx 接收</span><span>CW 外部光源</span>';
lightLegend.hidden = true;
stage.append(lightLegend);

for (const id of ['xray', 'light']) {
  const control = $(`#${id}`);
  control.addEventListener('click', () => {
    const enabled = control.getAttribute('aria-pressed') !== 'true';
    control.setAttribute('aria-pressed', String(enabled));
    model?.[id](enabled);
    if (id === 'light') lightLegend.hidden = !enabled;
  });
}

document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => model?.view(button.dataset.view));
});

stage.addEventListener('keydown', event => {
  const rotation = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  if (event.target !== stage || !model) return;
  if (rotation[event.key]) {
    event.preventDefault();
    model.rotate(...rotation[event.key]);
  }
  if (['+', '=', '-'].includes(event.key)) {
    event.preventDefault();
    model.view(event.key === '-' ? 'out' : 'in');
  }
});

const entries = parts.flatMap(part => part.vendors.map(vendor => ({ ...vendor, part })));
const timelineCompanies = [...new Set(taiwanMilestones.map(event => event.company))]
  .sort((a, b) => a.localeCompare(b, 'zh-TW'));
const timelineCompany = $('#timeline-company');
timelineCompany.insertAdjacentHTML('beforeend', timelineCompanies
  .map(company => `<option value="${company}">${company} · ${stockListings[company]}</option>`).join(''));

function renderTimeline() {
  const company = timelineCompany.value;
  const milestones = taiwanMilestones.filter(event => !company || event.company === company);
  $('#timeline-count').textContent = `${milestones.length} 筆公開里程碑`;
  $('#timeline-list').innerHTML = milestones.map(event => {
    const { date, company, partId, variant, title, note, source } = event;
    const part = byId.get(partId);
    return `<li class="timeline-event" style="${highlight(part)}">
      <time datetime="${date}">${date.length === 4 ? `${date} 年` : date}</time>
      <article class="timeline-card">
        <div class="timeline-meta"><span>${companyName(company)}</span>${progressBadge(event)}</div>
        <h3>
          <button type="button" class="timeline-jump" data-open-part="${partId}" data-open-company="${company}" data-open-variant="${variant ?? ''}">
            <span>${title}</span><span class="timeline-part">在 3D 查看 ${part.short} ${icon('chevron')}</span>
          </button>
        </h3>
        <p>${note}</p>
        ${linkedSource(source, `${icon('link')} ${sources[source][0]}`, 'timeline-source')}
      </article>
    </li>`;
  }).join('');
}

const categories = [...new Set(parts.map(part => part.category))];
const regions = [...new Set(entries.map(entry => entry.region))].sort((a, b) => a.localeCompare(b, 'zh-TW'));
$('#filters').innerHTML = ['', ...categories].map(group => `<button type="button" data-group="${group}" aria-pressed="${!group}">${group || '全部元件'}</button>`).join('');
$('#region').insertAdjacentHTML('beforeend', regions.map(region => `<option>${region}</option>`).join(''));
$('#evidence').insertAdjacentHTML('beforeend', Object.entries(evidenceNames).map(([type, label]) => `<option value="${type}">${label}</option>`).join(''));
$('#progress-filter').insertAdjacentHTML('beforeend', Object.entries(progressNames).map(([stage, label]) => `<option value="${stage}">${label}</option>`).join(''));

function renderDirectory() {
  const query = $('#search').value.trim().toLocaleLowerCase();
  const evidenceType = $('#evidence').value;
  const selectedRegion = $('#region').value;
  const selectedProgress = $('#progress-filter').value;
  const matches = entries.filter(({ company, role, region, part, relation = '', evidence: type, progress }) =>
    (!category || part.category === category) && (!evidenceType || evidenceType === type) &&
    (!selectedRegion || region === selectedRegion) &&
    (!selectedProgress || progress?.stage === selectedProgress) &&
    `${company} ${stockListings[company] ?? ''} ${role} ${part.name} ${part.english} ${part.short} ${region} ${relation}`.toLocaleLowerCase().includes(query));
  $('#result-count').textContent = `${matches.length} 筆元件與廠商對應`;
  $('#directory-grid').innerHTML = matches.map(({ company, role, region, part, evidence: type, source, relation, variant: entryVariant, progress }) => `
    <article class="directory-card" style="${highlight(part)}">
      <header><h3>${companyName(company)}</h3><span class="region">${region}</span></header>
      <p>${role}</p>
      <div class="directory-badges">${evidence(type)}${relation ? `<span class="vendor-group-title">${relation}</span>` : ''}</div>
      ${progressDetails(progress)}
      <footer>
        <button type="button" data-open-part="${part.id}" data-open-company="${company}" data-open-variant="${entryVariant ?? ''}">${legiblePart(part)}</button>
        ${linkedSource(source, `來源 ${icon('link')}`)}
      </footer>
    </article>`).join('') || '<p class="empty">找不到符合條件的資料。</p>';
}

$('#filters').addEventListener('click', event => {
  const button = event.target.closest('[data-group]');
  if (!button) return;
  category = button.dataset.group;
  document.querySelectorAll('[data-group]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  renderDirectory();
});

document.querySelector('main').addEventListener('click', event => {
  const button = event.target.closest('[data-open-part]');
  if (!button) return;
  const { openPart, openCompany, openVariant } = button.dataset;
  if (openVariant && openVariant !== variant) switchVariant(openVariant);
  openExplorerPart(openPart, openCompany);
});

function updateNav() {
  const location = window.location.hash || '#explorer';
  document.querySelectorAll('nav a').forEach(link => {
    const active = link.hash === location;
    link.classList.toggle('nav-current', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function openExplorerPart(id, company) {
  showVendors(id);
  if (location.hash !== '#explorer') history.pushState(null, '', '#explorer');
  updateNav();
  const row = company && [...vendorList.querySelectorAll('.vendor-row')]
    .find(link => link.querySelector('.vendor-name').textContent === company);
  if (row) vendorList.scrollTop = row.getBoundingClientRect().top - vendorList.getBoundingClientRect().top;
  (row || vendorTitle).focus({ preventScroll: true });
  stage.scrollIntoView({ block: 'center' });
}
mountOpticalGuide($('#optical-guide'), openExplorerPart);
window.addEventListener('hashchange', updateNav);
$('#search').addEventListener('input', renderDirectory);
$('#region').addEventListener('change', renderDirectory);
$('#evidence').addEventListener('change', renderDirectory);
$('#progress-filter').addEventListener('change', renderDirectory);
timelineCompany.addEventListener('change', renderTimeline);
$('#source-links').innerHTML = Object.entries(sources).map(([key, [title]]) => `<li>${linkedSource(key, title)}</li>`).join('');
renderTimeline();
renderDirectory();
updateNav();
selectPart(selected.id);

function setModelAvailability(available) {
  $('#stage-fallback').hidden = available;
  $('#callouts').hidden = !available;
  $('#canvas-host').hidden = !available;
  document.querySelectorAll('[data-view], #spread, #xray, #light').forEach(control => { control.disabled = !available; });
}

try {
  const { createModel } = await import('./model.js');
  model = createModel($('#canvas-host'), { select: showVendors, project: projectCallouts, available: setModelAvailability });
  model.select(selected.id, selected.color);
  model.variant(variant);
  for (const id of ['xray', 'light']) model[id]($(`#${id}`).getAttribute('aria-pressed') === 'true');
  applySpread();
} catch (error) {
  console.warn('CPO Atlas: WebGL model unavailable', error);
  setModelAvailability(false);
}
