// ========== MAIN APPLICATION ENTRY POINT ==========
import { initDuckDB, loadSamples } from './data.js?v=116';
import { setupEventListeners } from './ui.js?v=116';
import { goBackOneLevel, clearAllFilters, navigateToFilterLevel } from './sunburst.js?v=116';
import { setupPlot } from './plot.js?v=116';
import { setupCompareTaxa, openComparePanel } from './compare.js?v=116';
import { state, domainColors } from './state.js?v=116';
import { convertResults, cleanName, getStatus, pct, fmt } from './utils.js?v=116';

// Make navigation functions globally accessible for onclick handlers
window.goBackOneLevel = goBackOneLevel;
window.clearAllFilters = clearAllFilters;
window.navigateToFilterLevel = navigateToFilterLevel;

// ========== RESIZE HANDLE FUNCTIONALITY ==========
function setupResizeHandle() {
    const handle = document.getElementById('resize-handle');
    const sunburstPanel = document.getElementById('sunburst-panel');
    const contentArea = document.querySelector('.content-area');

    if (!handle || !sunburstPanel || !contentArea) return;

    let isResizing = false;
    let startX = 0;
    let startWidth = 0;

    handle.addEventListener('mousedown', (e) => {
        isResizing = true;
        startX = e.clientX;
        startWidth = sunburstPanel.offsetWidth;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        const delta = e.clientX - startX;
        const newWidth = Math.min(Math.max(280, startWidth + delta), contentArea.offsetWidth * 0.5);
        sunburstPanel.style.width = newWidth + 'px';
    });

    document.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        }
    });
}

// ========== COMPARE SAMPLES OVERLAY ==========
function setupCompareSamplesOverlay() {
    setupPlot();
    setupCompareTaxa();
    const win = document.getElementById('samples-window');
    document.getElementById('compare-samples-btn').addEventListener('click', openCompareSamplesOverlay);
    document.getElementById('compare-taxa-btn').addEventListener('click', openComparePanel);
    document.getElementById('samples-close').addEventListener('click', closeCompareOverlay);
    document.getElementById('samples-clear').addEventListener('click', () => window.clearCompareFilter());
    win.addEventListener('click', (e) => { if (e.target === win) closeCompareOverlay(); });
    document.querySelectorAll('#samples-show button').forEach(b => b.addEventListener('click', () => {
        compareTaxaFilterMode = b.dataset.filter;
        refreshAllTaxaLists();
    }));
}

function closeCompareOverlay() {
    document.getElementById('samples-window').close();
}

function openCompareSamplesOverlay() {
    const win = document.getElementById('samples-window');
    const samples = [...state.selectedSamples];
    currentFilteredDataMap = null;
    compareTaxaFilterMode = 'all';
    win.classList.toggle('none', !samples.length);
    document.getElementById('samples-count').textContent = samples.length ? `${samples.length} sample${samples.length > 1 ? 's' : ''}` : '';
    win.classList.toggle('single', samples.length === 1); // nothing to share
    renderCompareSunbursts(samples);
    refreshAllTaxaLists();
    if (!win.open) win.showModal();
    win.scrollTop = 0;
}

// Store all compare sunbursts for linked interactions
const compareSunbursts = [];
let compareTurn = 0; // ignores samples still loading from an earlier opening

// Calculate which taxa appear in multiple samples
// Can pass filteredDataMap to use filtered data instead of full data
function getCommonTaxaAcrossSamples(filteredDataMap = null) {
    const taxonCounts = new Map();

    compareSunbursts.forEach(sb => {
        // Use filtered data if provided, otherwise use full data
        const dataToUse = filteredDataMap ? filteredDataMap.get(sb.sample) : sb.data;
        if (!dataToUse) return;

        const seen = new Set(); // Prevent counting same taxon twice in one sample
        dataToUse.forEach(d => {
            const taxonName = cleanName(d.species) || cleanName(d.genus);
            if (taxonName && !seen.has(taxonName)) {
                seen.add(taxonName);
                taxonCounts.set(taxonName, (taxonCounts.get(taxonName) || 0) + 1);
            }
        });
    });

    // Return set of taxa present in more than one sample
    const commonTaxa = new Set();
    taxonCounts.forEach((count, taxon) => {
        if (count > 1) commonTaxa.add(taxon);
    });
    return commonTaxa;
}

// Store current filtered data for common taxa calculation
let currentFilteredDataMap = null;

let compareTaxaFilterMode = 'all';

// Update shared/unique counts in the filter buttons
function updateTaxaCounts() {
    const commonTaxa = getCommonTaxaAcrossSamples(currentFilteredDataMap);
    let totalUnique = 0;
    let totalShared = commonTaxa.size;

    // Count all unique taxa (those in only one sample)
    const allTaxa = new Set();
    compareSunbursts.forEach(sb => {
        const dataToUse = currentFilteredDataMap ? currentFilteredDataMap.get(sb.sample) : sb.data;
        if (!dataToUse) return;
        dataToUse.forEach(d => {
            const taxonName = cleanName(d.species) || cleanName(d.genus);
            if (taxonName) allTaxa.add(taxonName);
        });
    });
    totalUnique = allTaxa.size - commonTaxa.size;

    const sharedCountEl = document.getElementById('shared-count');
    const uniqueCountEl = document.getElementById('unique-count');
    if (sharedCountEl) sharedCountEl.textContent = totalShared;
    if (uniqueCountEl) uniqueCountEl.textContent = totalUnique;
}

// Refresh all taxa lists with current filter mode
function refreshAllTaxaLists() {
    updateTaxaCounts();
    document.querySelectorAll('#samples-show button').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === compareTaxaFilterMode));
    const clear = document.getElementById('samples-clear');
    clear.hidden = !currentFilteredDataMap;
    const shared = getCommonTaxaAcrossSamples(currentFilteredDataMap);
    compareSunbursts.forEach(sb => {
        const own = currentFilteredDataMap?.get(sb.sample) || sb.data;
        sb.stats = `${fmt(own.filter(d => getStatus(d) === 'damaged').length)} of ${fmt(own.length)} taxa damaged`;
        document.getElementById(`compare-stats-${sb.index}`).textContent = sb.stats;
        sb.centerEl.innerHTML = `<b>${fmt(own.length)}</b><span>${own.length === 1 ? 'taxon' : 'taxa'}</span>`;
        renderTaxaList(document.getElementById(`compare-taxa-${sb.index}`), own, sb.sample, shared);
    });
}

function renderCompareSunbursts(samples) {
    const grid = document.getElementById('samples-grid');
    const turn = ++compareTurn;
    compareSunbursts.length = 0;
    grid.innerHTML = samples.map((sample, i) => `
        <section>
            <h3>${sample}</h3>
            <p class="sample-line" id="compare-stats-${i}">Loading</p>
            <div class="sample-rings"><div id="compare-svg-container-${i}"></div><div class="sample-centre" id="compare-center-${i}"></div></div>
            <div id="compare-taxa-${i}"></div>
        </section>`).join('');
    samples.forEach((sample, i) => loadSampleData(sample, i, turn));
}

async function loadSampleData(sample, index, turn) {
    if (!state.conn) return;
    try {
        const data = convertResults(await state.conn.query(`
            SELECT * FROM meta
            WHERE sample = '${sample.replace(/'/g, "''")}'
              AND (domain = 'd__Bacteria' OR domain = 'd__Archaea')
            ORDER BY damage DESC
        `));
        if (turn !== compareTurn) return;
        if (!data.length) {
            document.getElementById(`compare-stats-${index}`).textContent = 'No taxa found';
            return;
        }
        renderMiniSunburst(document.getElementById(`compare-svg-container-${index}`), data, index, sample, document.getElementById(`compare-center-${index}`));
        refreshAllTaxaLists();
    } catch (err) {
        console.error('Error loading sample data:', err);
        if (turn === compareTurn) document.getElementById(`compare-stats-${index}`).textContent = 'Could not load this sample';
    }
}

function renderMiniSunburst(container, data, index, sample, centerEl) {
    // Build hierarchy
    const hierarchy = { name: 'root', children: [] };
    data.forEach(d => {
        const path = [d.domain, d.phylum, d.class_, d.order_, d.family, d.genus];
        let current = hierarchy;
        path.forEach(name => {
            if (!name) return;
            let child = current.children.find(c => c.name === name);
            if (!child) {
                child = { name, children: [] };
                current.children.push(child);
            }
            current = child;
        });
        current.children.push({ name: d.species || d.reference, children: [], data: d });
    });

    const width = 220;
    const height = 220;
    const radius = width / 2;
    const centerPadding = 30; // Space for center text
    const usableRadius = radius - centerPadding;

    const svg = d3.select(container)
        .append('svg')
        .attr('width', width)
        .attr('height', height)
        .attr('viewBox', [-width/2, -height/2, width, height]);

    const g = svg.append('g');

    const root = d3.hierarchy(hierarchy)
        .sum(d => d.data ? Number(d.data.n_reads) || 1 : 0)
        .sort((a, b) => b.value - a.value);

    const partition = d3.partition().size([2 * Math.PI, root.height + 1]);
    partition(root);

    // Store original coordinates
    root.each(d => d.current = { x0: d.x0, x1: d.x1, y0: d.y0, y1: d.y1 });

    function getColor(d) {
        let node = d;
        while (node) {
            if (node.data.name && node.data.name.startsWith('d__')) {
                return domainColors[node.data.name] || '#6b7280';
            }
            node = node.parent;
        }
        return '#6b7280';
    }

    const arc = d3.arc()
        .startAngle(d => d.current.x0)
        .endAngle(d => d.current.x1)
        .padAngle(0.003)
        .padRadius(radius * 1.5)
        .innerRadius(d => centerPadding + d.current.y0 * usableRadius / (root.height + 1))
        .outerRadius(d => Math.max(centerPadding + d.current.y0 * usableRadius / (root.height + 1), centerPadding + d.current.y1 * usableRadius / (root.height + 1) - 1));

    function arcVisible(d) {
        return d.y1 <= (root.height + 1) && d.y0 >= 1 && d.x1 > d.x0;
    }

    const paths = g.append('g')
        .selectAll('path')
        .data(root.descendants().slice(1))
        .join('path')
        .attr('fill', d => {
            const base = getColor(d);
            return d3.color(base).darker((d.depth - 1) * 0.15);
        })
        .attr('fill-opacity', d => arcVisible(d.current) ? 0.85 : 0)
        .attr('pointer-events', d => arcVisible(d.current) ? 'auto' : 'none')
        .attr('d', d => arc(d))
        .style('cursor', 'pointer')
        .on('mouseover', function(event, d) {
            if (arcVisible(d.current)) highlightTaxonInAllSunbursts(d.data.name);
        })
        .on('mouseout', resetAllSunburstHighlights)
        .on('click', function(event, p) {
            event.stopPropagation();

            // If leaf, filter by species
            if (p.data && p.data.data) {
                filterByTaxon(p.data.name);
                return;
            }

            // Zoom all sunbursts together
            zoomAllSunbursts(p);
        });

    // Center circle for zoom out
    const parent = g.append('circle')
        .datum(root)
        .attr('r', centerPadding)
        .attr('fill', 'none')
        .attr('pointer-events', 'all')
        .style('cursor', 'pointer')
        .on('click', function(event, p) {
            zoomAllSunbursts(p);
        });

    // Store this sunburst for linked interactions
    compareSunbursts.push({
        index,
        sample,
        paths,
        root,
        data,
        centerEl,
        arc,
        g,
        parent,
        radius,
        centerPadding,
        arcVisible
    });
}

// Zoom all compare sunbursts together
function zoomAllSunbursts(targetNode) {
    compareSunbursts.forEach(sb => {
        // Find equivalent node in this sunburst's hierarchy
        const targetName = targetNode.data.name;
        let p = sb.root, found = targetName === 'root';

        if (targetName !== 'root') {
            // Find node with same name
            sb.root.each(d => {
                if (d.data.name === targetName) { p = d; found = true; }
            });
        }

        sb.g.node().closest('.sample-rings').classList.toggle('absent', !found);

        sb.root.each(d => d.target = {
            x0: Math.max(0, Math.min(1, (d.x0 - p.x0) / (p.x1 - p.x0))) * 2 * Math.PI,
            x1: Math.max(0, Math.min(1, (d.x1 - p.x0) / (p.x1 - p.x0))) * 2 * Math.PI,
            y0: Math.max(0, d.y0 - p.depth),
            y1: Math.max(0, d.y1 - p.depth)
        });

        const t = sb.g.transition().duration(750);

        sb.paths.transition(t)
            .tween('data', d => {
                const i = d3.interpolate(d.current, d.target);
                return t => d.current = i(t);
            })
            .filter(function(d) {
                return +this.getAttribute('fill-opacity') || sb.arcVisible(d.target);
            })
            .attr('fill-opacity', d => sb.arcVisible(d.target) ? 0.85 : 0)
            .attr('pointer-events', d => sb.arcVisible(d.target) ? 'auto' : 'none')
            .attrTween('d', d => () => sb.arc(d));

        sb.parent.datum(p.parent || sb.root);
        sb.parent.transition(t)
            .attr('r', p.depth === 0 ? 0 : sb.centerPadding);
    });

    // Update filter
    if (targetNode.data.name !== 'root') {
        filterByTaxon(targetNode.data.name);
    } else {
        window.clearCompareFilter(false);
    }
}

// Highlight a taxon across all compare sunbursts
function highlightTaxonInAllSunbursts(taxonName) {
    compareSunbursts.forEach(sb => {
        sb.paths.attr('fill-opacity', d => !sb.arcVisible(d.current) ? 0
            : d.ancestors().some(a => a.data.name === taxonName) ? 1 : 0.25);
        const node = sb.root.find(d => d.data.name === taxonName);
        document.getElementById(`compare-stats-${sb.index}`).textContent =
            `${cleanName(taxonName) || taxonName}, ${node ? `${fmt(node.value)} reads` : 'not found'}`;
    });
}

// Reset all sunburst highlights
function resetAllSunburstHighlights() {
    compareSunbursts.forEach(sb => {
        sb.paths.attr('fill-opacity', d => sb.arcVisible(d.current) ? 0.85 : 0);
        document.getElementById(`compare-stats-${sb.index}`).textContent = sb.stats;
    });
}

function renderTaxaList(container, taxa, sample, shared) {
    const name = (d) => cleanName(d.species) || cleanName(d.genus);
    const list = taxa.filter(d => compareTaxaFilterMode === 'all' || shared.has(name(d)) === (compareTaxaFilterMode === 'shared'))
        .sort((a, b) => (b.damage || 0) - (a.damage || 0));
    const top = list.slice(0, 8);
    container.innerHTML = top.length ? `
        <div class="sample-list-head"><span>Most damaged${list.length > 8 ? `, 8 of ${fmt(list.length)}` : ''}</span><span>Damage</span></div>
        ${top.map(d => `
            <button type="button" class="taxa-list-item" data-id="${d.id}" data-sample="${sample}" data-taxon="${name(d) || ''}" data-level="${cleanName(d.species) ? 'species' : name(d) ? 'genus' : 'reference'}" title="${name(d) || d.reference}: compare it in these samples">
                <i class="${shared.has(name(d)) ? 'shared' : ''}"></i><span>${name(d) || d.reference}</span><b>${pct(d.damage)}%</b>
            </button>`).join('')}` : `<p class="sample-none">No ${compareTaxaFilterMode === 'all' ? '' : `${compareTaxaFilterMode} `}taxa here</p>`;

    // Click handlers - open Compare Taxa view for that taxon
    container.querySelectorAll('.taxa-list-item').forEach(item => {
        item.addEventListener('click', async () => {
            const taxonName = item.dataset.taxon;
            const taxonLevel = item.dataset.level;

            if (!taxonName || taxonLevel === 'reference') {
                // If no taxon name, fall back to selecting the reference
                const id = Number(item.dataset.id);
                const sampleName = item.dataset.sample;
                closeCompareOverlay();
                const { selectSample, selectReference } = await import('./actions.js?v=116');
                if (state.currentSample !== sampleName) {
                    selectSample(sampleName);
                    setTimeout(() => selectReference(id), 500);
                } else {
                    selectReference(id);
                }
                return;
            }

            // Get the selected samples from the compare sunbursts
            const selectedSamples = compareSunbursts.map(sb => sb.sample);

            // Close compare samples overlay and open Compare Taxa view
            closeCompareOverlay();
            const { trackTaxonAcrossSamples } = await import('./compare.js?v=116');
            trackTaxonAcrossSamples(taxonName, taxonLevel, selectedSamples);
        });
    });
}

async function filterByTaxon(taxonName) {
    if (!taxonName || taxonName === 'root') return;

    const { applyFilters } = await import('./data.js?v=116');
    const { renderTable } = await import('./table.js?v=116');
    const { updateFilterIndicator } = await import('./sunburst.js?v=116');

    state.filterPath = [taxonName];
    state.filters.search = taxonName;

    updateFilterIndicator();
    applyFilters();
    renderTable();

    const ranks = ['domain', 'phylum', 'class_', 'order_', 'family', 'genus', 'species', 'reference'];
    currentFilteredDataMap = new Map(compareSunbursts.map(sb => [sb.sample, sb.data.filter(d => ranks.some(k => d[k] === taxonName))]));
    document.getElementById('samples-clear-name').textContent = cleanName(taxonName) || taxonName;
    refreshAllTaxaLists();
}

window.clearCompareFilter = async function(zoom = true) {
    if (zoom && compareSunbursts.length) return zoomAllSunbursts(compareSunbursts[0].root);
    const { applyFilters } = await import('./data.js?v=116');
    const { renderTable } = await import('./table.js?v=116');
    const { updateFilterIndicator } = await import('./sunburst.js?v=116');

    state.filterPath = [];
    state.filters.search = '';

    currentFilteredDataMap = null;

    updateFilterIndicator();
    applyFilters();
    renderTable();

    refreshAllTaxaLists();
};

// Initialize
async function init() {
    try {
        await initDuckDB();
        await loadSamples();
        setupEventListeners();
        setupResizeHandle();
        setupCompareSamplesOverlay();
    } catch (e) {
        console.error('Init error:', e);
        document.getElementById('sample-list').innerHTML = `
            <div class="empty-state">
                <h4>Error loading data</h4>
                <p>${e.message}</p>
            </div>
        `;
    }
}

init();
