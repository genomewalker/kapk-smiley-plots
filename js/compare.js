// ========== COMPARE TAXA: ticked taxa side by side, or one taxon in every sample ==========
import { state } from './state.js?v=116';
import { cleanName, convertResults, fmt, getStatus, n } from './utils.js?v=116';
import { DOMAIN, ENDS, STATS, VARIABLES, at, density, el, logged, named } from './plot.js?v=116';
import { toggleCompare } from './actions.js?v=116';

const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const GREY = '#93a09c'; // more taxa than colours
const LEVELS = { species: 's__', genus: 'g__', family: 'f__', order: 'o__', class: 'c__', phylum: 'p__', domain: 'd__' };
const COLUMN = { order: 'order_', class: 'class_' };
const POSITIONS = d3.range(1, 26);
const EXPORT = ['sample', 'reference', 'domain', 'phylum', 'class_', 'order_', 'family', 'genus', 'species', 'damage', 'significance', 'n_reads', 'n_alns', 'read_length_mean', 'read_ani_mean', 'gc_content',
    'coverage_mean', 'breadth', 'breadth_exp_ratio', 'norm_entropy', 'norm_gini', 'map_A', 'map_q', 'map_phi', 'map_c'];

const $ = (id) => document.getElementById(id);
const quoted = (s) => `'${String(s).replace(/'/g, "''")}'`;
const get = (d, k) => POSITIONS.map(i => n(d[k + i]));
const slots = new Map(); // id of a ticked taxon: its colour, kept while others come and go
const samples = new Map(); // sample: the values of all its taxa, for the distributions
let win, svg, lines = [], drawing = 0;
let tracked = null; // the taxon followed through the samples: { name, level, rows, only, back }
let chosen = null, sort = { key: null, down: true };

const rows = () => {
    const list = [...tracked ? tracked.rows : state.compareList];
    return sort.key ? list.sort((a, b) => (sort.down ? 1 : -1) * (n(b[sort.key]) - n(a[sort.key]))) : list;
};

function colors(list) {
    if (tracked) return new Map(list.length > COLORS.length ? [] : tracked.rows.map((d, i) => [d.id, COLORS[i]]));
    for (const id of slots.keys()) if (!list.some(d => d.id === id)) slots.delete(id);
    for (const d of state.compareList) {
        const free = COLORS.find(c => ![...slots.values()].includes(c));
        if (free && !slots.has(d.id)) slots.set(d.id, free);
    }
    return slots;
}

async function loadSamples(names) {
    const missing = names.filter(s => !samples.has(s));
    if (!missing.length) return;
    const found = convertResults(await state.conn.query(`SELECT sample, ${STATS.join(', ')} FROM meta
        WHERE sample IN (${missing.map(quoted).join(',')}) AND domain IN ('d__Bacteria', 'd__Archaea')`));
    for (const s of missing) {
        const own = found.filter(d => d.sample === s);
        samples.set(s, Object.fromEntries(STATS.map(k => [k, own.map(d => at(k, n(d[k])))])));
    }
}

// ---------- The window ----------
async function draw() {
    const list = rows(), turn = ++drawing, used = [...new Set(list.map(d => d.sample))];
    await loadSamples(used);
    if (turn !== drawing) return;
    win.classList.toggle('none', !list.length);
    $('taxa-back').hidden = !tracked?.back;
    $('taxa-add').hidden = Boolean(tracked);
    $('taxa-export').hidden = !list.length;
    $('taxa-clear').hidden = Boolean(tracked) || !list.length;
    $('taxa-find').placeholder = `Add a taxon from ${state.currentSample}`;
    if (tracked) {
        if (tracked.level === 'species') named($('taxa-title'), tracked.rows[0] || { species: tracked.name });
        else $('taxa-title').textContent = tracked.name;
        const total = tracked.only?.length || state.samples.length, genomes = list.length > used.length ? `${fmt(list.length)} genomes in ` : 'in ';
        $('taxa-count').textContent = `${genomes}${used.length} of ${total} samples`;
        $('taxa-empty-text').textContent = `${tracked.name} was not found in ${tracked.only ? 'the selected samples' : 'any sample'}.`;
    } else {
        $('taxa-title').textContent = 'Compare taxa';
        $('taxa-count').textContent = list.length ? `${fmt(list.length)} ${list.length === 1 ? 'taxon' : 'taxa'} from ${used.length === 1 ? used[0] : `${used.length} samples`}` : '';
        $('taxa-empty-text').textContent = 'Tick taxa in the table, or find one with the search above.';
    }
    $('taxa-start').hidden = Boolean(tracked);
    if (!list.length) {
        $('taxa-count').textContent = '';
        $('taxa-rows').replaceChildren();
        lines = [];
        colors(list);
        return;
    }
    if (!list.some(d => d.id === chosen)) chosen = null;
    const color = colors(list);
    table(list, used, color);
    curves(list, color);
    light(chosen);
}

// One row for each taxon: its values, and where they stand among all taxa of its sample.
function table(list, used, color) {
    const scale = Object.fromEntries(STATS.map(k => {
        let [lo, hi] = d3.extent(used.flatMap(s => samples.get(s)[k]));
        if (lo === hi) { lo -= 1; hi += 1; }
        return [k, { lo, hi, place: (v) => 100 * (v - lo) / (hi - lo) }];
    }));
    const shape = d3.area().curve(d3.curveBasis).x(q => q[0]).y0(20).y1(q => 20 - 19 * q[1]);
    const shapes = new Map(used.map(s => [s, Object.fromEntries(STATS.map(k => [k, shape(density(samples.get(s)[k].map(scale[k].place)))]))]));

    d3.select('#taxa-head').selectAll('th.value').data(STATS).join('th').attr('class', 'value').attr('scope', 'col')
        .attr('aria-sort', k => sort.key !== k ? null : sort.down ? 'descending' : 'ascending')
        .html(k => `<button type="button" title="Sort">${k === 'damage' ? 'Damage (<i>D</i><sub>max</sub>)' : VARIABLES[k][0].replace(' of coverage', '')}</button>`)
        .select('button').on('click', (_, k) => { sort = sort.key === k ? { key: k, down: !sort.down } : { key: k, down: true }; draw(); });
    $('taxa-first').textContent = tracked ? 'Sample' : 'Taxon';

    $('taxa-rows').replaceChildren(...list.map(d => {
        const tr = el('tr'), th = el('th'), who = el('button', 'who'), dot = el('i', getStatus(d) === 'damaged' ? '' : 'hollow'), name = el('b'), sub = el('span');
        tr.dataset.id = d.id;
        tr.style.setProperty('--own', color.get(d.id) || GREY);
        th.scope = 'row';
        who.type = 'button';
        if (tracked) name.textContent = d.sample; else named(name, d);
        if (tracked && tracked.level !== 'species') named(sub, d); else sub.textContent = tracked ? d.reference : `${d.sample}, ${d.reference}`;
        who.title = `${cleanName(d.species)}, ${d.sample}, ${d.reference}`;
        who.append(dot, name, sub);
        th.append(who);
        tr.append(th, ...STATS.map(k => {
            const td = el('td'), strip = el('div', 'strip'), own = samples.get(d.sample)[k], v = at(k, n(d[k]));
            strip.innerHTML = `<svg viewBox="0 0 100 20" preserveAspectRatio="none"><path d="${shapes.get(d.sample)[k]}"/></svg><i style="left:${scale[k].place(v)}%"></i>`;
            td.dataset.label = VARIABLES[k][0].replace(' of coverage', '');
            td.title = `Higher than ${Math.round(100 * own.filter(q => q < v).length / own.length)}% of the taxa in ${d.sample}${logged(k) ? ' (log scale)' : ''}`;
            td.append(el('span', '', VARIABLES[k][1](n(d[k]))), strip);
            return td;
        }));
        const last = el('td', 'acts'), act = (label, path, run) => {
            const b = el('button');
            b.type = 'button';
            b.title = b.ariaLabel = label;
            b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${path}"/></svg>`;
            b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
            last.append(b);
        };
        if (tracked) {
            const added = state.compareList.some(r => r.id === d.id);
            act(added ? 'Remove from the comparison' : 'Add to the comparison', added ? 'm5 12 5 5 9-10' : 'M12 5v14M5 12h14', () => toggleCompare(d));
        } else {
            act('Show this taxon in all samples', 'm12 3 9 5-9 5-9-5zM3 13l9 5 9-5', () => trackTaxonAcrossSamples(cleanName(d.species), 'species', null, true));
            act('Remove', 'M6 6l12 12M18 6 6 18', () => toggleCompare(d));
        }
        tr.append(last);
        return tr;
    }));
    // The ends of the scale that the values of a column share.
    d3.select('#taxa-scale').selectAll('td.value').data(STATS).join(enter => enter.insert('td', '.acts')).attr('class', 'value').html(k => {
        const text = (q) => {
            const v = logged(k) ? 10 ** q : q;
            if (k === 'n_reads' && v >= 1000) return d3.format('.2~s')(v);
            return k === 'coverage_mean' && v >= 10 ? `${Math.round(v)}×` : VARIABLES[k][1](v);
        };
        return `<span>${text(scale[k].lo)}</span><span>${text(scale[k].hi)}</span>`;
    });
}

// The damage at both ends of the reads, all taxa on the same axes.
function curves(list, color) {
    const W = $('taxa-curves').clientWidth, H = $('taxa-curves').clientHeight, phone = W < 600;
    if (!W || !list.length) return;
    const L = 52, R = 6, T = 24, B = 44, gap = phone ? 18 : 36, half = (W - L - R - gap) / 2, floor = H - B;
    const top = Math.max(0.1, d3.max(list, d => Math.max(n(d.fp1), n(d.fm1), n(d.dp1), n(d.dm1)))), y = d3.scaleLinear([0, top * 1.04], [floor - 6, T]);
    const x = { fp: d3.scaleLinear([1, 25], [L + 8, L + half]), fm: d3.scaleLinear([1, 25], [W - R - 8, W - R - half]) };
    const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    svg.attr('viewBox', `0 0 ${W} ${H}`).select('.axes').html(line(L, T, L, floor) + line(L, floor, L + half, floor) + line(W - R - half, floor, W - R, floor)
        + y.ticks(4).map(v => `${line(L - 6, y(v), L, y(v))}<text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${+(v * 100).toFixed(1)}</text>`).join('')
        + Object.values(x).flatMap(s => (phone ? [1, 10, 20] : [1, 5, 10, 15, 20, 25]).map(v => `${line(s(v), floor, s(v), floor + 6)}<text x="${s(v)}" y="${floor + 20}" text-anchor="middle">${v}</text>`)).join('')
        + Object.keys(x).map(k => `<text class="end" x="${(x[k](1) + x[k](25)) / 2}" y="14" text-anchor="middle">${ENDS[k][0]}</text>`).join('')
        + `<text class="title" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">Position from the end of the read</text><text class="title" transform="translate(12 ${(T + floor) / 2}) rotate(-90)" text-anchor="middle">Frequency (%)</text>`);
    lines = list.flatMap(d => [['fp', 'dp'], ['fm', 'dm']].map(([k, model]) => ({ d, k, seen: get(d, k), fit: get(d, model), x: x[k], y })));
    const path = (l) => d3.line((_, i) => l.x(i + 1), v => y(v))(l.fit);
    const g = svg.select('.lines').selectAll('g').data(lines, l => l.d.id + l.k).join(enter => {
        const one = enter.append('g');
        one.append('path');
        return one;
    }).attr('data-id', l => l.d.id).style('--own', l => color.get(l.d.id) || GREY);
    g.select('path').attr('d', path);
    g.selectAll('circle').data(l => l.seen.map((v, i) => [l.x(i + 1), y(v)])).join('circle').attr('r', 2).attr('cx', p => p[0]).attr('cy', p => p[1]);
    win.classList.toggle('many', list.length > COLORS.length);
}

// A taxon under the pointer, or the one chosen, stands out in the plot and in the table.
function light(id) {
    win.classList.toggle('lit', id !== null);
    win.querySelectorAll('[data-id]').forEach(e => e.classList.toggle('on', Number(e.dataset.id) === id));
    svg.select('.lines').selectAll('g').filter(l => l.d.id === id).raise();
    win.querySelectorAll('.who').forEach(b => { b.ariaPressed = String(Number(b.closest('tr').dataset.id) === chosen); });
}

function choose(id) {
    chosen = chosen === id ? null : id;
    light(chosen);
}

function nearest(e) {
    const [px, py] = d3.pointer(e, svg.node());
    let best = null;
    for (const l of lines) {
        const i = Math.round(l.x.invert(px)) - 1;
        if (i < 0 || i > 24) continue;
        const away = Math.abs(l.y(l.fit[i]) - py);
        if (away < (best?.away ?? 28)) best = { l, i, away };
    }
    return best;
}

function hover(e) {
    const hit = nearest(e), tip = $('taxa-tip');
    tip.hidden = !hit;
    svg.style('cursor', hit ? 'pointer' : null);
    light(hit ? hit.l.d.id : chosen);
    if (!hit) return;
    const { l, i } = hit, title = el('strong'), facts = el('dl'), box = $('taxa-curves');
    named(title, l.d);
    for (const [k, v] of [['Observed', l.seen[i]], ['Fitted', l.fit[i]]]) facts.append(el('dt', '', k), el('dd', '', `${(v * 100).toFixed(1)}%`));
    tip.replaceChildren(title, el('span', '', `${l.d.sample}, ${ENDS[l.k][0]}, position ${i + 1}`), facts);
    const px = l.x(i + 1), py = l.y(l.fit[i]);
    tip.style.left = `${px + 16 + tip.offsetWidth > box.clientWidth ? Math.max(0, px - 16 - tip.offsetWidth) : px + 16}px`;
    tip.style.top = `${Math.max(0, Math.min(py - tip.offsetHeight / 2, box.clientHeight - tip.offsetHeight))}px`;
}

// ---------- Search ----------
function suggest() {
    const words = $('taxa-find').value.trim().toLowerCase(), box = $('taxa-hits');
    const hits = !words ? [] : state.sampleData.filter(d => d.domain in DOMAIN && !state.compareList.some(r => r.id === d.id)
        && ['phylum', 'family', 'genus', 'species', 'reference'].some(k => d[k]?.toLowerCase().includes(words))).sort((a, b) => n(b.n_reads) - n(a.n_reads)).slice(0, 7);
    box.replaceChildren(...hits.map(d => {
        const b = el('button'), name = el('b');
        b.type = 'button';
        named(name, d);
        b.append(name, el('span', '', `${(n(d.damage) * 100).toFixed(1)}% damage, ${fmt(d.n_reads)} reads`));
        b.addEventListener('click', () => { toggleCompare(d); $('taxa-find').value = ''; suggest(); $('taxa-find').focus(); });
        return b;
    }), ...words && !hits.length ? [el('p', '', `No other taxon in ${state.currentSample} matches.`)] : []);
    box.hidden = !words;
}

function searchKeys(e) {
    const hits = [...$('taxa-hits').querySelectorAll('button')], now = hits.indexOf(document.activeElement);
    if (e.key === 'Enter' && now < 0 && hits.length) { e.preventDefault(); hits[0].click(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = now + (e.key === 'ArrowDown' ? 1 : -1);
        (next < 0 ? $('taxa-find') : hits[Math.min(next, hits.length - 1)])?.focus();
    }
    if (e.key === 'Escape' && !$('taxa-hits').hidden) { e.preventDefault(); $('taxa-find').value = ''; suggest(); $('taxa-find').focus(); }
}

function save() {
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const text = [[...EXPORT.map(k => k.replace(/_$/, '')), 'status'], ...rows().map(d => [...EXPORT.map(k => d[k]), getStatus(d)])].map(r => r.map(cell).join(',')).join('\n');
    const a = el('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.href = url;
    a.download = `${tracked ? `${tracked.name.replace(/[^a-zA-Z0-9]+/g, '_')}_in_samples` : 'compared_taxa'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

function show() {
    sort = { key: null, down: true };
    chosen = null;
    if (!win.open) win.showModal();
    win.querySelector('.taxa-table').scrollTop = 0;
    return draw();
}

export function openComparePanel() {
    tracked = null;
    return show();
}

export async function trackTaxonAcrossSamples(name, level = 'species', only = null, back = false) {
    if (!state.conn) return;
    const column = COLUMN[level] || (level in LEVELS ? level : 'species');
    const found = convertResults(await state.conn.query(`SELECT m.*, f.* EXCLUDE (id) FROM meta m JOIN freq f ON m.id = f.id
        WHERE m.${column} IN (${quoted(name)}, ${quoted((LEVELS[level] || 's__') + name)}) AND m.domain IN ('d__Bacteria', 'd__Archaea')
        ${only?.length ? `AND m.sample IN (${only.map(quoted).join(',')})` : ''} ORDER BY m.damage DESC, m.id`));
    tracked = { name, level, rows: found, only: only?.length ? only : null, back };
    await show();
}

export function setupCompareTaxa() {
    win = $('taxa-window');
    svg = d3.select('#taxa-svg');
    svg.html('<g class="axes"></g><g class="lines"></g>');
    $('taxa-close').addEventListener('click', () => win.close());
    win.addEventListener('click', (e) => { if (e.target === win) win.close(); });
    $('taxa-back').addEventListener('click', openComparePanel);
    $('taxa-export').addEventListener('click', save);
    $('taxa-clear').addEventListener('click', () => toggleCompare(null));
    $('taxa-start').addEventListener('click', () => {
        const damaged = state.sampleData.filter(d => d.domain in DOMAIN && getStatus(d) === 'damaged');
        const first = d3.rollups(damaged, list => d3.greatest(list, d => n(d.n_reads)), d => d.family).map(([, d]) => d);
        toggleCompare(...first.sort((a, b) => n(b.n_reads) - n(a.n_reads)).slice(0, 5));
        $('taxa-title').focus();
    });
    $('taxa-find').addEventListener('input', suggest);
    $('taxa-add').addEventListener('keydown', searchKeys);
    $('taxa-add').addEventListener('focusout', (e) => { if (!$('taxa-add').contains(e.relatedTarget)) $('taxa-hits').hidden = true; });
    $('taxa-find').addEventListener('focus', suggest);
    svg.on('pointermove', hover).on('pointerleave', () => { $('taxa-tip').hidden = true; light(chosen); }).on('click', (e) => { const hit = nearest(e); if (hit) choose(hit.l.d.id); });
    const body = $('taxa-rows'), row = (e) => Number(e.target.closest('tr')?.dataset.id);
    body.addEventListener('click', (e) => choose(row(e)));
    body.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') light(row(e)); });
    body.addEventListener('pointerleave', () => light(chosen));
    new ResizeObserver(() => { if (win.open) { const list = rows(); curves(list, colors(list)); light(chosen); } }).observe($('taxa-curves'));
    document.addEventListener('compare:changed', () => {
        const button = $('compare-taxa-btn'), count = state.compareList.length;
        let badge = button.querySelector('.basket-badge');
        if (!badge) button.append(badge = el('span', 'basket-badge'));
        badge.textContent = count;
        badge.hidden = !count;
        if (win.open) draw();
    });
}

window.trackTaxonAcrossSamples = trackTaxonAcrossSamples;
