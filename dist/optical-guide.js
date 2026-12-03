import { parts, sources } from './data.js';

const modes = {
  dsp: {
    name: '可插拔', optics: 'DSP 光模組', position: '交換器前面板', host: 'DSP 光模組', source: 'npo',
    description: '交換器 ASIC 經電氣走線連到前面板，光模組在前面板完成光電轉換。DSP 在模組內做高速訊號處理。'
  },
  lpo: {
    name: 'LPO', optics: '線性光模組', position: '交換器前面板', host: '線性光模組', source: 'lpo',
    description: '光模組仍可從前面板插拔。模組省去 DSP，因此主機 SerDes 與電氣通道的訊號品質更重要。此路徑示範兩端皆採 LPO。'
  },
  npo: {
    name: 'NPO', optics: '近封裝光引擎', position: 'ASIC 附近 · 獨立封裝', host: '可插拔模組', source: 'npo', internal: true,
    description: '交換器端的光引擎移到 ASIC 附近，使用較短的電氣通道。兩者仍在各自封裝中，光纖延伸到面板。'
  },
  cpo: {
    name: 'CPO', optics: '共封裝光引擎', position: '與 ASIC 共用封裝', host: '可插拔模組', source: 'architecture', internal: true,
    description: '光引擎與交換 ASIC 整合在同一封裝，縮短封裝內高速電氣通道。在採外部光源的設計中，雷射經另一條光路供光。'
  },
};

const platforms = [
  ['Broadcom Bailly', 'Ethernet', '51.2 Tb/s', '8 顆 6.4T 光引擎', 'bailly'],
  ['Broadcom Davisson', 'Ethernet', '102.4 Tb/s', '16 顆 6.4T DR 光引擎', 'davisson'],
  ['NVIDIA Quantum-X Q3450', 'InfiniBand', '115.2 Tb/s', '144 × 800G，光學子組件可插接', 'quantum'],
  ['NVIDIA Spectrum-X SN6800', 'Ethernet', '409.6 Tb/s', '512 × 800G，內建光纖重排', 'architecture'],
];

const format = new Intl.NumberFormat('zh-TW');
const partById = new Map(parts.map(part => [part.id, part]));

function sourceLink(key, label = sources[key][0]) {
  return `<a href="${sources[key][1]}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

export function estimateFabric(gpus, ports, fibersPerLink, mode) {
  if (!Number.isSafeInteger(gpus) || gpus < 1 || gpus > 200000 ||
      !Number.isSafeInteger(ports) || ports < 2 || ports % 2 ||
      !Number.isSafeInteger(fibersPerLink) || fibersPerLink < 1 || !Object.hasOwn(modes, mode)) {
    return null;
  }

  const capacities = [ports, ports ** 2 / 2, ports ** 3 / 4];
  const layers = capacities.findIndex(capacity => gpus <= capacity) + 1;
  if (!layers) return { capacity: capacities[2] };

  const links = gpus * layers;
  const engineEnds = modes[mode].internal ? 2 * links - gpus : 0;
  return { layers, links, fibers: links * fibersPerLink, pluggableEnds: 2 * links - engineEnds, engineEnds };
}

function routeFor(mode) {
  const config = modes[mode];
  return [
    { id: 'gpu', name: 'GPU', group: '運算托盤', connection: '電氣', detail: '這條路徑追蹤跨機櫃流量。GPU 經主機的電氣介面把資料交給網路介面，由網卡送往運算網路。', source: 'rack' },
    { id: 'nic', name: '主機網卡', group: config.host, connection: '光纖', detail: mode === 'lpo' ? '網卡的線性光模組把電訊號轉成光訊號，主機端負責高速電氣通道的訊號處理。' : '網卡端以可插拔光模組完成光電轉換。此導覽在 NPO 與 CPO 模式只改變交換器端的整合方式。', source: mode === 'lpo' ? 'lpo' : 'fabric' },
    { id: 'fiber', name: '光纖與配線', group: '跳線 · 配線架 · 主幹光纜', connection: '光纖', detail: '光纖把資料送到 Leaf 的面板。需要連往其他機櫃時，Leaf 經 Spine 和其他 Leaf 繼續轉送。現場可經配線架整理多芯主幹與跳線。', inspect: mode === 'cpo' ? ['fiber'] : [], source: 'fabric' },
    { id: 'optics', name: config.optics, group: config.position, connection: '電氣', detail: mode === 'cpo' ? 'EIC 和 PIC 配合進行光電轉換。光纖透過對準介面接到 PIC，外部雷射可另行送入連續波光源。' : config.description, inspect: mode === 'cpo' ? ['pic', 'eic', 'coupler', 'rcp', 'fau', 'els'] : [], source: config.source },
    { id: 'asic', name: '交換 ASIC', group: mode === 'cpo' ? '共封裝基板' : '交換器主板', detail: 'ASIC 處理封包或網路交換。它與光學之間的高速電氣傳輸距離，取決於光學放在面板、封裝旁或同一封裝。', inspect: mode === 'cpo' ? ['asic', 'substrate'] : [], source: config.source },
  ];
}

export function mountOpticalGuide(root, onInspect) {
  const find = selector => root.querySelector(selector);
  const modeButtons = find('#guide-modes');
  const network = find('#guide-network');
  const detail = find('#guide-stage-detail');
  const gpuInput = find('#guide-gpus');
  const ports = find('#guide-ports');
  const fibers = find('#guide-fibers');
  const results = find('#guide-results');
  let mode = 'cpo';
  let stage = 'optics';
  let route;

  modeButtons.innerHTML = Object.entries(modes).map(([key, config]) =>
    `<button type="button" data-guide-mode="${key}" aria-pressed="false">${config.name}</button>`).join('');
  find('#guide-platforms').innerHTML = platforms.map(([name, fabric, bandwidth, note, source]) =>
    `<tr><th scope="row">${sourceLink(source, name)}<small>${fabric}</small></th><td>${bandwidth}</td><td>${note}</td></tr>`).join('');
  find('#guide-spec-sources').innerHTML = ['dr8', 'dr4and8', 'fr4', 'oif', 'davisson'].map(key => sourceLink(key)).join('');
  find('#guide-transition-sources').innerHTML = ['npo', 'coi'].map(key => sourceLink(key)).join('');

  function selectStage(id) {
    stage = id;
    const node = route.find(item => item.id === id);
    network.querySelectorAll('[data-guide-stage]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.guideStage === id));
    });
    const links = (node.inspect ?? []).map(partId => {
      const part = partById.get(partId);
      return `<a href="#explorer" data-guide-part="${part.id}" style="--guide-part:${part.color}">${part.short} · ${part.name}</a>`;
    }).join('');
    detail.innerHTML = `<div><h4>${node.name}</h4><p>${node.detail}</p></div>
      ${links ? `<div class="guide-part-links"><span>在 3D 模型查看</span><div>${links}</div></div>` : ''}
      <div class="guide-inline-source">${sourceLink(node.source)}</div>`;
  }

  function renderEstimate() {
    find('#guide-calc-mode').textContent = `光學架構 · ${modes[mode].name}`;
    const estimate = estimateFabric(gpuInput.valueAsNumber, Number(ports.value), Number(fibers.value), mode);
    gpuInput.setAttribute('aria-invalid', String(!estimate));
    if (!estimate) {
      results.innerHTML = '<p class="guide-calc-message">請輸入 1 至 200,000 之間的整數 GPU 數。</p>';
      return;
    }
    if (estimate.capacity) {
      results.innerHTML = `<p class="guide-calc-message">超出此三層模型的 ${format.format(estimate.capacity)} 顆 GPU 上限。請增加埠數或另建拓撲。</p>`;
      return;
    }
    results.innerHTML = [
      ['拓撲層數', estimate.layers], ['鏈路段數', estimate.links], ['資料纖芯', estimate.fibers],
      ['可插拔模組端點', estimate.pluggableEnds], ['光引擎承接端點', estimate.engineEnds],
    ].map(([label, value]) => `<div><strong>${format.format(value)}</strong><span>${label}</span></div>`).join('');
  }

  function renderMode() {
    const config = modes[mode];
    modeButtons.querySelectorAll('[data-guide-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.guideMode === mode));
    });
    find('#guide-mode-description').textContent = config.description;
    route = routeFor(mode);
    network.dataset.layout = mode;
    network.innerHTML = route.map(node => `
      <div class="guide-node-slot" data-medium="${node.connection ?? ''}">
        <button type="button" data-guide-stage="${node.id}" aria-pressed="false">
          <span>${node.group}</span><strong>${node.name}</strong>
        </button>
        ${node.connection ? `<span class="guide-medium" aria-label="下一段為${node.connection}">${node.connection}</span>` : ''}
      </div>`).join('');
    selectStage(stage);
    renderEstimate();
  }

  modeButtons.addEventListener('click', event => {
    const button = event.target.closest('[data-guide-mode]');
    if (!button) return;
    mode = button.dataset.guideMode;
    renderMode();
  });
  network.addEventListener('click', event => {
    const button = event.target.closest('[data-guide-stage]');
    if (button) selectStage(button.dataset.guideStage);
  });
  detail.addEventListener('click', event => {
    const link = event.target.closest('[data-guide-part]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onInspect(link.dataset.guidePart);
  });
  gpuInput.addEventListener('input', renderEstimate);
  [ports, fibers].forEach(input => input.addEventListener('change', renderEstimate));
  renderMode();
}
