// ========== PLOT WINDOW: four variables of the taxa in the table, and the selected taxon below ==========
import { state } from './state.js?v=116';
import { cleanName, fmt, n, getStatus } from './utils.js?v=116';

const percent = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
// column: [name, text of one value, kind of axis, log scale]
export const VARIABLES = {
    damage: ['Damage', percent, 'percent'],
    significance: ['Significance', v => v.toFixed(1)],
    n_reads: ['Reads', fmt, 'count', true],
    read_ani_mean: ['Read identity', v => `${v.toFixed(1)}%`, 'of100'],
    read_length_mean: ['Read length', v => `${v.toFixed(0)} bp`, 'bp'],
    breadth: ['Breadth of coverage', v => percent(v, v < 0.1 ? 2 : 1), 'percent', true],
    breadth_exp_ratio: ['Obs./exp. breadth', v => v.toFixed(2)],
    coverage_mean: ['Mean coverage', v => `${v < 0.1 ? v.toFixed(3) : v.toFixed(2)}×`, 'times', true],
    cov_evenness: ['Coverage evenness', v => v.toFixed(2)],
    norm_entropy: ['Normalised entropy', v => v.toFixed(2)],
    norm_gini: ['Normalised Gini', v => v.toFixed(2)],
    map_q: ['Damage decay (q)', v => v.toFixed(2)],
    map_c: ['Background (c)', v => v.toFixed(3)],
    reference_length: ['Reference length', v => `${(v / 1e6).toFixed(2)} Mb`, 'Mb'],
};
export const STATS = ['damage', 'significance', 'n_reads', 'read_length_mean', 'read_ani_mean', 'breadth', 'breadth_exp_ratio', 'coverage_mean'];
export const DOMAIN = { d__Bacteria: ['Bacteria', '#3fa35b'], d__Archaea: ['Archaea', '#8a45d8'] };
const RAMP = ['#f3b63f', '#e9785a', '#b8437f', '#4a2a7d'];
const GREY = '#93a09c'; // taxa that are not damaged
const LIMITS = { damage: 0.11, significance: 2, n_reads: 134 }; // a damaged taxon reaches all three
const UNITS = { percent: ' (%)', of100: ' (%)', bp: ' (bp)', times: ' (×)', Mb: ' (Mb)' };
export const ENDS = { fp: ['5′ C→T', '#d9483b'], fm: ['3′ G→A', '#2f7fc4'] };

const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pen = document.createElement('canvas').getContext('2d');
let win, svg, zoom, M, points = [], base = null, view = null, hovered = null, drawn = '';
let current = null, wanted = null, all = true; // references of the taxon shown and of the one the reader chose; false hides taxa that are not damaged

export const logged = (key) => Boolean(VARIABLES[key][3]);
export const at = (key, v) => logged(key) ? Math.log10(Math.max(v, 1e-9)) : v;
const selected = () => state.sampleData.find(d => d.reference === current);

function scaleFor(key, range) {
    const log = logged(key);
    let [lo, hi] = d3.extent(points, p => at(key, n(p.d[key])));
    if (lo === hi) { lo -= 0.5; hi += 0.5; }
    const pad = (hi - lo) * 0.06;
    lo = lo >= 0 && !log ? Math.max(0, lo - pad) : lo - pad;
    hi += pad;
    return log ? d3.scaleLog([10 ** lo, 10 ** hi], range) : d3.scaleLinear([lo, hi], range);
}

function ticks(scale, key, count) {
    const [, , kind, log] = VARIABLES[key], [lo, hi] = scale.domain();
    let places = [];
    if (log) for (const steps of [[1], [1, 3], [1, 2, 5]]) {
        places = d3.range(Math.floor(Math.log10(lo)), Math.ceil(Math.log10(hi)) + 1).flatMap(e => steps.map(s => s * 10 ** e)).filter(v => v >= lo && v <= hi);
        if (places.length >= 3) break;
    }
    if (places.length < 3) places = d3.ticks(lo, hi, count);
    const unit = { percent: 100, Mb: 1e-6 }[kind] || 1;
    const step = log ? d3.min(places) : places[1] - places[0];
    const digits = (v) => Math.max(0, -Math.floor(Math.log10((log ? v : step) * unit) + 1e-9));
    const decimals = d3.max(places, digits);
    return places.map(v => [v, kind === 'count' ? d3.format('~s')(v)
        : log ? String(+(v * unit).toPrecision(3)) : (v * unit).toFixed(decimals)]);
}

// Smoothed distribution of a list of positions between 0 and 100, highest value 1.
export function density(places, bins = 60) {
    const step = 100 / bins, count = new Array(bins + 1).fill(0);
    for (const v of places) count[Math.round(v / step)]++;
    const kernel = d3.range(-6, 7).map(i => Math.exp(-i * i / 8));
    const smooth = count.map((_, i) => d3.sum(kernel, (k, j) => k * (count[i + j - 6] || 0)));
    const top = d3.max(smooth) || 1;
    return smooth.map((v, i) => [i * step, v / top]);
}

// Colour of each point and the key that explains it.
function coloring(key) {
    const box = $('plot-key');
    box.textContent = '';
    if (key === 'domain') {
        for (const [name, color] of Object.values(DOMAIN)) {
            const dot = el('i');
            dot.style.background = color;
            const item = el('span');
            item.append(dot, name);
            box.append(item);
        }
        return d => DOMAIN[d.domain][1];
    }
    // The ends of the colour scale leave out the most extreme 4% on each side, so that the rest can be told apart.
    const some = points.filter(p => p.damaged), values = (some.length ? some : points).map(p => n(p.d[key])).sort(d3.ascending);
    const lo = d3.quantileSorted(values, 0.04), hi = d3.quantileSorted(values, 0.96), text = VARIABLES[key][1];
    const ramp = d3.piecewise(d3.interpolateLab, RAMP), bar = el('i', 'ramp');
    bar.style.background = `linear-gradient(90deg,${RAMP.join()})`;
    box.append(el('span', '', values[0] < lo ? `≤ ${text(lo)}` : text(lo)), bar, el('span', '', values.at(-1) > hi ? `≥ ${text(hi)}` : text(hi)));
    return d => ramp(hi === lo ? 0.5 : Math.min(1, Math.max(0, (at(key, n(d[key])) - at(key, lo)) / (at(key, hi) - at(key, lo)))));
}

// A menu is as wide as its chosen name.
function fit(menu) {
    pen.font = `600 ${getComputedStyle(menu).fontSize} ${getComputedStyle(menu).fontFamily}`;
    menu.style.width = `${Math.ceil(pen.measureText(menu.selectedOptions[0]?.text || '').width) + 22}px`;
}

// Two example sizes, at round values.
function sizeKey(key, most, big, small) {
    const box = $('plot-sizes');
    box.textContent = '';
    if (!key) return;
    const unit = 10 ** Math.floor(Math.log10(most)), high = [5, 2, 1].find(m => m * unit <= most) * unit, kind = VARIABLES[key][2];
    for (const v of [high / 50, high]) {
        const dot = el('i'), item = el('span');
        dot.style.width = dot.style.height = `${2 * (small + big * Math.sqrt(v / most))}px`;
        item.append(dot, kind === 'count' ? d3.format('~s')(v) : kind === 'percent' ? `${+(v * 100).toPrecision(1)}%` : `${+v.toPrecision(1)}×`);
        box.append(item);
    }
}

function draw() {
    const box = $('plot-area'), W = box.clientWidth, H = box.clientHeight;
    if (!win.open || W < 50 || H < 50) return;
    const phone = W < 600;
    M = phone ? { left: 68, right: 24, top: 34, bottom: 72 } : { left: 92, right: 40, top: 34, bottom: 72 };
    $('plot-y').style.top = `${(M.top + H - M.bottom) / 2}px`;
    $('plot-x').style.left = `${(M.left + W - M.right) / 2}px`;
    const [x, y, size, color] = ['plot-x', 'plot-y', 'plot-size', 'plot-color'].map(id => $(id).value);
    win.querySelectorAll('select').forEach(fit);
    const logs = [x, y].filter(logged), every = state.filteredData, whole = every.filter(d => logs.every(k => n(d[k]) > 0));
    points = whole.map(d => ({ d, damaged: getStatus(d) === 'damaged' })).filter(p => all || p.damaged);
    svg.attr('width', W).attr('height', H);
    $('plot-empty').hidden = points.length > 0;
    const missing = every.length - whole.length;
    $('plot-count').textContent = `n = ${fmt(whole.length)} taxa, ${fmt(whole.filter(d => getStatus(d) === 'damaged').length)} damaged${missing ? ` (${missing} with a value of 0 not shown)` : ''}`;
    $('plot-status').setAttribute('aria-pressed', String(all));
    hover(null);

    const frame = `${W} ${H}`, axes = `${x} ${y} ${state.currentSample} ${points.length}`;
    if (drawn !== `${frame} ${axes}`) view = d3.zoomIdentity;
    drawn = `${frame} ${axes}`;

    if (points.length) {
        base = { x, y, color, sx: scaleFor(x, [M.left, W - M.right]), sy: scaleFor(y, [H - M.bottom, M.top]) };
        const fill = coloring(color), most = size && d3.max(points, p => n(p.d[size])), big = phone ? 6 : 9;
        for (const p of points) {
            p.color = p.damaged ? fill(p.d) : GREY;
            p.r = size ? (phone ? 2.2 : 2.8) + big * Math.sqrt(n(p.d[size]) / most) : phone ? 3.2 : 4;
            p.bx = base.sx(n(p.d[x])); p.by = base.sy(n(p.d[y]));
        }
        sizeKey(size, most, big, phone ? 2.2 : 2.8);
        points.sort((a, b) => a.damaged - b.damaged || b.r - a.r);
    } else { $('plot-key').textContent = ''; $('plot-sizes').textContent = ''; base = null; }

    svg.select('.dots').selectAll('circle').data(points, p => p.d.reference).join('circle').order()
        .attr('r', p => p.r).attr('fill', p => p.damaged ? p.color : '#fff').attr('class', p => p.damaged ? '' : 'open');
    svg.select('clipPath rect').attr('x', M.left - 10).attr('y', M.top - 12).attr('width', W - M.left - M.right + 24).attr('height', H - M.top - M.bottom + 22);
    const area = [[M.left, M.top], [W - M.right, H - M.bottom]];
    zoom.extent(area).translateExtent(area);
    svg.property('__zoom', view);
    place();
    find();
    // The chosen taxon is kept from sample to sample. Where it is absent, the most significant one is shown.
    const here = (r) => points.some(p => p.d.reference === r);
    current = here(wanted) ? wanted : here(current) ? current : points.length ? d3.greatest(points, p => n(p.d.significance)).d.reference : null;
    mark();
    taxon();
}

// Everything that moves when the plot is zoomed.
function place() {
    const W = +svg.attr('width'), H = +svg.attr('height'), right = W - M.right, bottom = H - M.bottom;
    $('plot-reset').hidden = view.k === 1;
    if (!base) { svg.selectAll('.axes,.limits').selectAll('*').remove(); return; }
    const sx = view.rescaleX(base.sx), sy = view.rescaleY(base.sy);
    // The axes stand a little outside the points, with outward tick marks.
    const ax = M.left - 12, ay = bottom + 12, line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    const small = (scale, key) => { // unlabelled tick marks between the powers of ten
        if (!logged(key)) return [];
        const [lo, hi] = scale.domain();
        return d3.range(Math.floor(Math.log10(lo)), Math.ceil(Math.log10(hi)) + 1).flatMap(e => d3.range(1, 10).map(m => m * 10 ** e)).filter(v => v >= lo && v <= hi);
    };
    svg.select('.axes').html(line(ax, M.top, ax, ay) + line(ax, ay, right, ay)
        + small(sx, base.x).map(v => line(sx(v), ay, sx(v), ay + 3)).join('') + small(sy, base.y).map(v => line(ax - 3, sy(v), ax, sy(v))).join('')
        + ticks(sx, base.x, W < 600 ? 4 : 6).map(([v, t]) => `${line(sx(v), ay, sx(v), ay + 6)}<text x="${sx(v)}" y="${ay + 20}" text-anchor="middle">${t}</text>`).join('')
        + ticks(sy, base.y, 5).map(([v, t]) => `${line(ax - 6, sy(v), ax, sy(v))}<text x="${ax - 10}" y="${sy(v) + 4}" text-anchor="end">${t}</text>`).join(''));

    // Thresholds of the damaged taxa.
    const vx = sx(LIMITS[base.x] ?? NaN), vy = sy(LIMITS[base.y] ?? NaN), text = (k) => k === 'damage' ? '11%' : LIMITS[k];
    svg.select('.limits').html((vx > M.left && vx < right ? `${line(vx, M.top, vx, ay)}<text x="${vx + 6}" y="${M.top + 9}">Threshold ${text(base.x)}</text>` : '')
        + (vy > M.top && vy < bottom ? `${line(ax, vy, right, vy)}<text x="${right}" y="${vy - 6}" text-anchor="end">Threshold ${text(base.y)}</text>` : ''));
    for (const p of points) {
        p.x = view.applyX(p.bx); p.y = view.applyY(p.by);
        p.inside = p.x >= M.left - 1 && p.x <= right + 1 && p.y >= M.top - 1 && p.y <= bottom + 1;
    }
    svg.select('.dots').selectAll('circle').style('transform', p => `translate(${p.x}px,${p.y}px)`);

    mark();
}

// Genus and species names are italic. Placeholder codes and higher ranks are not.
function nameParts(d) {
    const name = cleanName(d.species), [genus, ...rest] = name.split(' '), epithet = rest.join(' ');
    if (!/^[A-Z][a-z]+(_[A-Z]+)?$/.test(genus) || ['phylum', 'class_', 'order_', 'family'].some(k => cleanName(d[k]) === genus)) return ['', name];
    return /^[a-z]+(_[A-Z]+)?$/.test(epithet) ? [name, ''] : [genus, epithet && ` ${epithet}`];
}
export const named = (box, d) => { const [genus, rest] = nameParts(d); box.replaceChildren(...genus ? [el('i', '', genus)] : [], rest); };

// The selected taxon: a ring and its name.
function mark() {
    const p = points.find(q => q.d.reference === current), g = svg.select('.chosen');
    g.attr('display', p?.inside && base ? null : 'none');
    if (!p?.inside || !base) return;
    const name = cleanName(p.d.species), [genus, rest] = nameParts(p.d), right = +svg.attr('width') - 12;
    pen.font = `600 13px ${getComputedStyle(win).fontFamily}`;
    const w = pen.measureText(name).width, gap = p.r + 10, beside = p.x + gap + w <= right;
    g.select('.dot').attr('cx', p.x).attr('cy', p.y).attr('r', p.r).attr('fill', p.damaged ? p.color : '#fff').classed('open', !p.damaged);
    g.select('.ring').attr('cx', p.x).attr('cy', p.y).attr('r', p.r + 3);
    // The name stands beside the point, or above it where the plot ends.
    g.select('.genus').text(genus);
    g.select('.rest').text(rest);
    g.select('text').attr('x', beside ? p.x + gap : Math.max(12, Math.min(p.x - w / 2, right - w))).attr('y', beside ? p.y + 4.5 : p.y > 60 ? p.y - gap : p.y + gap + 10);
}

// Nearest point under the pointer, so that small and overlapping points can be picked.
function nearest(e) {
    const [px, py] = d3.pointer(e, svg.node());
    let best = null, distance = Infinity;
    for (const p of points) {
        const gap = Math.hypot(p.x - px, p.y - py);
        if (p.inside && !p.off && gap <= Math.max(p.r, 14) && gap < distance) { best = p; distance = gap; }
    }
    return best;
}

function hover(p) {
    if (p === hovered) return;
    hovered = p;
    svg.style('cursor', p ? 'pointer' : null);
    svg.select('.over').attr('display', p ? null : 'none');
    const tip = $('plot-tip');
    tip.hidden = !p;
    if (!p) return;
    svg.select('.over').attr('cx', p.x).attr('cy', p.y).attr('r', p.r + 3);
    const title = el('strong');
    named(title, p.d);
    tip.replaceChildren(title, el('span', '', cleanName(p.d.phylum)));
    const list = el('dl');
    for (const k of new Set([base.x, base.y, $('plot-size').value, base.color])) if (k in VARIABLES) list.append(el('dt', '', VARIABLES[k][0]), el('dd', '', VARIABLES[k][1](n(p.d[k]))));
    tip.append(list);
    const area = $('plot-area'), gap = p.r + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(4, p.x + gap + w < area.clientWidth ? p.x + gap : p.x - gap - w)}px`;
    tip.style.top = `${Math.max(4, Math.min(area.clientHeight - h - 4, p.y - h / 2))}px`;
}

function choose(d) {
    current = wanted = d.reference;
    mark();
    taxon();
}

// Taxa that match the search stay in colour.
function find() {
    const words = $('plot-find').value.trim().toLowerCase();
    let hits = 0;
    for (const p of points) {
        const hit = ['domain', 'phylum', 'class_', 'order_', 'family', 'genus', 'species', 'reference'].some(k => p.d[k]?.toLowerCase().includes(words));
        p.off = Boolean(words) && !hit;
        hits += hit;
    }
    svg.select('.dots').selectAll('circle').classed('off', p => p.off);
    $('plot-found').textContent = words ? fmt(hits) : '';
}

// ---------- The selected taxon ----------
function taxon() {
    const d = selected(), box = $('plot-taxon');
    box.classList.toggle('none', !d);
    if (!d) {
        $('taxon-name').textContent = 'No taxon selected';
        return;
    }
    named($('taxon-name'), d);
    $('taxon-name').title = cleanName(d.species);
    const lineage = ['domain', 'phylum', 'class_', 'order_', 'family'].map(k => cleanName(d[k]));
    $('taxon-line').textContent = [lineage[0], lineage[1], lineage[4]].join(', ');
    $('taxon-line').title = lineage.join(' › ');
    const status = getStatus(d);
    $('taxon-status').textContent = `${status === 'damaged' ? 'Damaged' : 'Not damaged'}, ${d.reference}`;

    // The variables on the plot are always among the numbers.
    const used = ['plot-x', 'plot-y', 'plot-size', 'plot-color'].map(id => $(id).value).filter(k => k in VARIABLES);
    const extra = used.filter(k => !STATS.includes(k)), keys = [...STATS];
    for (const k of new Set(extra)) keys[keys.findLastIndex(s => !used.includes(s) && STATS.includes(s))] = k;
    d3.select('#taxon-stats').selectAll('div.stat').data(keys, k => k).join(enter => {
        const s = enter.append('div').attr('class', 'stat');
        s.append('span').html(k => k === 'damage' ? 'Damage (<i>D</i><sub>max</sub>)' : VARIABLES[k][0].replace(' of coverage', ''));
        s.append('b');
        const strip = s.append('div').attr('class', 'strip');
        strip.append('svg').attr('viewBox', '0 0 100 20').attr('preserveAspectRatio', 'none').append('path');
        strip.append('i');
        return s;
    }).order().each(function (k) {
        // Where the taxon stands among all taxa of the sample.
        const s = d3.select(this), values = state.sampleData.filter(r => r.domain in DOMAIN).map(r => at(k, n(r[k]))), v = n(d[k]);
        let [lo, hi] = d3.extent(values);
        if (lo === hi) { lo -= 1; hi += 1; }
        const place = (q) => 100 * (q - lo) / (hi - lo);
        s.select('b').text(VARIABLES[k][1](v));
        s.select('.strip path').attr('d', d3.area().curve(d3.curveBasis).x(q => q[0]).y0(20).y1(q => 20 - 19 * q[1])(density(values.map(place))));
        s.select('.strip i').style('left', `${place(at(k, v))}%`);
        s.attr('title', `Higher than ${Math.round(100 * values.filter(q => q < at(k, v)).length / values.length)}% of the taxa in this sample${logged(k) ? ' (log scale)' : ''}`);
    });
    damageCurve(d);
}

// Observed frequencies (points) and the fitted model (line) at both ends of the reads.
export function damageCurve(d, target = '#taxon-curve') {
    const W = 300, H = 156, L = 44, R = 4, T = 20, B = 34, gap = 22, half = (W - L - R - gap) / 2;
    const get = (row, k) => d3.range(1, 26).map(i => n(row[k + i]));
    // One scale for the whole sample, so that taxa can be compared as the selection changes.
    const max = Math.max(0.1, Math.ceil(10 * d3.max(state.sampleData.filter(r => r.domain in DOMAIN), r => Math.max(n(r.dp1), n(r.dm1), n(r.damage)))) / 10);
    const y = d3.scaleLinear([0, max], [H - B - 5, T]).clamp(true), floor = H - B;
    const x5 = d3.scaleLinear([0, 24], [L + 5, L + half]), x3 = d3.scaleLinear([0, 24], [W - R - 5, W - R - half]);
    const s = d3.select(target).attr('viewBox', `0 0 ${W} ${H}`), line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    s.select('.axis').html(line(L, T, L, floor) + line(L, floor, L + half, floor) + line(W - R - half, floor, W - R, floor)
        + [0, max / 2, max].map(v => `${line(L - 4, y(v), L, y(v))}<text x="${L - 7}" y="${y(v) + 3.5}" text-anchor="end">${Math.round(v * 100)}</text>`).join('')
        + [x5, x3].flatMap(x => [1, 10, 20].map(v => `${line(x(v - 1), floor, x(v - 1), floor + 4)}<text x="${x(v - 1)}" y="${floor + 14}" text-anchor="middle">${v}</text>`)).join('')
        + Object.values(ENDS).map(([t], i) => `<text class="end" x="${(i ? x3 : x5)(12)}" y="11" text-anchor="middle">${t}</text>`).join('')
        + `<text x="${(L + W - R) / 2}" y="${H - 5}" text-anchor="middle">Position from the end of the read</text><text transform="translate(10 ${(T + floor) / 2}) rotate(-90)" text-anchor="middle">Frequency (%)</text>`);
    for (const [k, model, x] of [['fp', 'dp', x5], ['fm', 'dm', x3]]) {
        const color = ENDS[k][1], seen = get(d, k), fit = get(d, model);
        const path = d3.line().x((_, i) => x(i)).y(v => y(v));
        s.select(`.${k}`).selectAll('circle').data(seen).join('circle').attr('r', 1.7).attr('fill', color).attr('cx', (_, i) => x(i)).attr('cy', v => y(v));
        s.select(`.${k} .fit`).attr('stroke', color).attr('d', path(fit));
    }
}

const CURVE = '<g class="axis"></g>' + Object.keys(ENDS).map(k => `<g class="${k}"><path class="fit"/></g>`).join('');
export const curveSvg = (id) => `<svg class="damage-curve" id="${id}" role="img" aria-label="Damage at both ends of the reads: observed frequencies as points, fitted model as a line">${CURVE}</svg>`;

async function toSample(sample) {
    const { selectSample } = await import('./actions.js?v=116');
    selectSample(sample);
}

// Left and right arrows go through the taxa along the horizontal axis.
function step(by) {
    const line = points.filter(p => p.inside && !p.off).sort((a, b) => a.x - b.x || a.d.id - b.d.id);
    const now = line.findIndex(p => p.d.reference === current);
    const next = now < 0 ? line[by > 0 ? 0 : line.length - 1] : line[now + by];
    if (next) choose(next.d);
}

function open() {
    const row = state.filteredData.find(d => d.id === state.selectedRef);
    if (row) wanted = row.reference;
    $('plot-sample').replaceChildren(...state.samples.map(s => new Option(s.sample, s.sample, false, s.sample === state.currentSample)));
    history.replaceState(null, '', '#plot');
    win.showModal();
    drawn = '';
    draw();
    svg.node().focus({ preventScroll: true });
}

// The table and the details of the page follow the selection made here.
async function closed() {
    history.replaceState(null, '', location.pathname + location.search);
    hover(null);
    const d = wanted === current && state.filteredData.find(r => r.reference === current);
    if (!d || d.id === state.selectedRef) return;
    const { selectReference } = await import('./actions.js?v=116');
    selectReference(d.id);
    const row = document.querySelector(`#table-body tr[data-id="${d.id}"]`), table = $('table-container');
    if (row) table.scrollTop = row.offsetTop - table.clientHeight / 2;
}

export function setupPlot() {
    win = $('plot-window');
    svg = d3.select('#plot-svg');
    svg.html(`<defs><clipPath id="plot-clip"><rect/></clipPath></defs><g class="axes"></g><g class="limits"></g>
        <g clip-path="url(#plot-clip)"><g class="dots"></g></g><circle class="over" display="none"/><g class="chosen" display="none"><circle class="dot"/><circle class="ring"/><text xml:space="preserve"><tspan class="genus"></tspan><tspan class="rest"></tspan></text></g>`);
    d3.select('#taxon-curve').html(CURVE);
    const options = (id, first, chosen, unit) => $(id).replaceChildren(...first, ...Object.entries(VARIABLES).map(([k, [name, , kind]]) => new Option(name + (unit && UNITS[kind] || ''), k, false, k === chosen)));
    options('plot-x', [], 'damage', true);
    options('plot-y', [], 'significance', true);
    options('plot-color', [new Option('Domain', 'domain')], 'domain');
    $('plot-size').replaceChildren(...['n_reads', 'breadth', 'coverage_mean'].map(k => new Option(VARIABLES[k][0], k)), new Option('Equal', ''));
    view = d3.zoomIdentity;
    zoom = d3.zoom().scaleExtent([1, 40]).clickDistance(4)
        // One finger scrolls the page of a phone, two fingers zoom the plot.
        .filter(e => !e.button && !(e.touches && e.touches.length < 2)).on('zoom', (e) => {
        view = e.transform;
        hover(null);
        place();
    });
    svg.call(zoom).on('dblclick.zoom', null);
    svg.on('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) hover(nearest(e)); })
        .on('pointerleave', () => hover(null))
        .on('click', (e) => { const p = nearest(e); if (p) choose(p.d); });
    $('plot-btn').addEventListener('click', open);
    $('plot-close').addEventListener('click', () => win.close());
    win.addEventListener('close', closed);
    win.addEventListener('click', (e) => { if (e.target === win) win.close(); });
    win.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') e.stopPropagation(); // closes this window only
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!by || e.target.closest('select,input')) return;
        e.preventDefault();
        step(by);
    });
    $('plot-reset').addEventListener('click', () => svg.call(zoom.transform, d3.zoomIdentity));
    $('taxon-previous').addEventListener('click', () => step(-1));
    $('taxon-next').addEventListener('click', () => step(1));
    ['plot-x', 'plot-y', 'plot-color', 'plot-size'].forEach(id => $(id).addEventListener('change', draw));
    $('plot-sample').addEventListener('change', (e) => toSample(e.target.value));
    $('plot-status').addEventListener('click', () => { all = !all; draw(); });
    $('plot-find').addEventListener('input', find);
    $('plot-find').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const hit = d3.greatest(points.filter(p => !p.off), p => n(p.d.n_reads));
        if (hit) choose(hit.d);
    });
    document.addEventListener('taxa:changed', () => {
        if (!win.open) return;
        $('plot-sample').value = state.currentSample;
        draw();
    });
    new ResizeObserver(draw).observe($('plot-area'));
    if (location.hash === '#plot') document.addEventListener('taxa:changed', open, { once: true });
}
