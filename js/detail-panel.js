// ========== DETAIL PANEL & SMILEY PLOT ==========
import { n, fmt, pct, cleanName, getStatus } from './utils.js?v=116';
import { damageCurve, curveSvg } from './plot.js?v=116';

// Store current data for modal
let currentDetailData = null;

export function renderDetailPanel(data) {
    currentDetailData = data;
    const content = document.getElementById('detail-content');
    const status = getStatus(data);

    // Update header with species name
    const speciesName = cleanName(data.species) || cleanName(data.genus) || data.reference;
    document.getElementById('detail-species').textContent = speciesName;

    content.innerHTML = `
        ${curveSvg('panel-curve')}

        <div class="metrics-row">
            <div class="metric"><span class="val">${pct(data.damage)}%</span><span class="lbl">Damage</span></div>
            <div class="metric"><span class="val">${n(data.significance).toFixed(1)}</span><span class="lbl">Significance</span></div>
            <div class="metric"><span class="val">${fmt(data.n_reads)}</span><span class="lbl">Reads</span></div>
        </div>

        <p class="detail-status"><b>${status === 'damaged' ? 'Damaged' : 'Not damaged'}</b></p>
        <div class="taxonomy-compact">
            ${[data.domain, data.phylum, data.class_, data.order_, data.family, data.genus].filter(Boolean).map(cleanName).join(' › ')}
        </div>

        <!-- Actions -->
        <div class="detail-actions-compact">
            <button class="action-btn-sm" onclick="window.trackCurrentTaxon()" title="Track across samples">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
                Track
            </button>
            <button class="action-btn-sm" onclick="window.openDetailModal()" title="Full details">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><line x1="21" y1="3" x2="14" y2="10"/></svg>
                Details
            </button>
        </div>

        <!-- Collapsible Sections -->
        <div class="accordion-container">
            <!-- Damage Analysis -->
            <div class="accordion-section" data-section="damage">
                <button class="accordion-header" onclick="toggleAccordion('damage')">
                    <div class="accordion-title">
                        <svg class="accordion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
                        </svg>
                        Damage Analysis
                    </div>
                    <svg class="accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="6 9 12 15 18 9"/>
                    </svg>
                </button>
                <div class="accordion-content">
                    <div class="mini-stats-row">
                        <div class="mini-stat"><span class="label" data-tooltip="Model-fitted damage estimate">Model damage</span><span class="value">${pct(data.map_damage)}%</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Model significance estimate">Model significance</span><span class="value">${n(data.map_significance).toFixed(2)}</span></div>
                    </div>
                    <div class="mini-stats-row">
                        <div class="mini-stat"><span class="label" data-tooltip="Amplitude - background-independent damage level">A</span><span class="value mono">${n(data.map_A).toFixed(4)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Decay rate - how fast damage decreases from ends">q</span><span class="value mono">${n(data.map_q).toFixed(4)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Concentration parameter for beta-binomial distribution">φ</span><span class="value mono">${n(data.map_phi).toFixed(2)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Background - baseline substitution rate from sequencing errors">c</span><span class="value mono">${n(data.map_c).toFixed(4)}</span></div>
                    </div>
                </div>
            </div>

            <!-- Read Statistics -->
            <div class="accordion-section" data-section="reads">
                <button class="accordion-header" onclick="toggleAccordion('reads')">
                    <div class="accordion-title">
                        <svg class="accordion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                        </svg>
                        Read Statistics
                    </div>
                    <svg class="accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="6 9 12 15 18 9"/>
                    </svg>
                </button>
                <div class="accordion-content">
                    <div class="mini-stats-row">
                        <div class="mini-stat"><span class="label" data-tooltip="Total number of alignments">Alignments</span><span class="value">${fmt(data.n_alns)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Mean read length ± std deviation">Length</span><span class="value">${n(data.read_length_mean).toFixed(0)}±${n(data.read_length_std).toFixed(0)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Average GC content of aligned reads">GC</span><span class="value">${n(data.gc_content).toFixed(1)}%</span></div>
                    </div>
                </div>
            </div>

            <!-- Mapping Quality -->
            <div class="accordion-section" data-section="mapping">
                <button class="accordion-header" onclick="toggleAccordion('mapping')">
                    <div class="accordion-title">
                        <svg class="accordion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                            <polyline points="22 4 12 14.01 9 11.01"/>
                        </svg>
                        Mapping Quality
                    </div>
                    <svg class="accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="6 9 12 15 18 9"/>
                    </svg>
                </button>
                <div class="accordion-content">
                    <div class="mini-stats-row">
                        <div class="mini-stat"><span class="label" data-tooltip="Average alignment score">Score</span><span class="value">${n(data.read_aln_score).toFixed(1)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Average edit distance (mismatches + indels)">Edit distance</span><span class="value">${n(data.edit_distances).toFixed(2)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Average Nucleotide Identity of aligned reads">ANI</span><span class="value">${n(data.read_ani_mean).toFixed(1)}%</span></div>
                    </div>
                </div>
            </div>

            <!-- Coverage -->
            <div class="accordion-section" data-section="coverage">
                <button class="accordion-header" onclick="toggleAccordion('coverage')">
                    <div class="accordion-title">
                        <svg class="accordion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                            <line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>
                        </svg>
                        Coverage
                    </div>
                    <svg class="accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="6 9 12 15 18 9"/>
                    </svg>
                </button>
                <div class="accordion-content">
                    <div class="mini-stats-row">
                        <div class="mini-stat"><span class="label" data-tooltip="Average sequencing depth across reference">Mean</span><span class="value">${n(data.coverage_mean).toFixed(2)}x</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="% of reference covered by ≥1 read">Breadth</span><span class="value">${pct(data.breadth)}%</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Expected breadth given coverage (1-e^-cov)">Expected</span><span class="value">${pct(data.exp_breadth)}%</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Breadth/Expected ratio - near 1.0 = good">Ratio</span><span class="value">${n(data.breadth_exp_ratio).toFixed(2)}</span></div>
                    </div>
                    <div class="mini-stats-row">
                        <div class="mini-stat"><span class="label" data-tooltip="Number of reference bases with coverage">Bases</span><span class="value">${fmt(data.bases_covered)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Total reference genome length">Reference</span><span class="value">${fmt(data.reference_length)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Coverage uniformity - higher = more even">Evenness</span><span class="value">${n(data.cov_evenness).toFixed(3)}</span></div>
                        <div class="mini-stat"><span class="label" data-tooltip="Normalized Gini - higher = more uneven/clumped">Gini</span><span class="value">${n(data.norm_gini).toFixed(3)}</span></div>
                    </div>
                </div>
            </div>

        </div>

        <!-- Reference ID at bottom -->
        <div class="reference-footer">
            <span class="ref-label">Reference:</span>
            <span class="ref-value">${data.reference}</span>
        </div>
    `;

    damageCurve(data, '#panel-curve');
    initAccordion();
}

// Accordion toggle function
window.toggleAccordion = function(sectionId) {
    const section = document.querySelector(`.accordion-section[data-section="${sectionId}"]`);
    if (section) {
        section.classList.toggle('open');
    }
};

// Initialize accordion - open first section by default
function initAccordion() {
    const firstSection = document.querySelector('.accordion-section');
    if (firstSection) {
        firstSection.classList.add('open');
    }
}

// Track current taxon across all samples
window.trackCurrentTaxon = async function() {
    if (!currentDetailData) return;

    // Determine what to track (species if available, otherwise genus)
    const taxonName = cleanName(currentDetailData.species) || cleanName(currentDetailData.genus);
    const taxonLevel = currentDetailData.species ? 'species' : 'genus';

    if (taxonName) {
        // Dynamically import compare.js to get the tracking function
        const { trackTaxonAcrossSamples } = await import('./compare.js?v=116');
        trackTaxonAcrossSamples(taxonName, taxonLevel);
    }
};

// Modal functions
window.openDetailModal = function() {
    if (!currentDetailData) return;

    // Create modal if it doesn't exist
    let modal = document.getElementById('detail-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'detail-modal';
        modal.className = 'detail-modal-overlay';
        document.body.appendChild(modal);
    }

    const data = currentDetailData;
    const status = getStatus(data);

    modal.innerHTML = `
        <div class="detail-modal">
            <div class="modal-header">
                <div class="modal-title-section">
                    <h2>${cleanName(data.species) || cleanName(data.genus) || data.reference}</h2>
                    <p class="modal-taxonomy">${[data.domain, data.phylum, data.class_, data.order_, data.family, data.genus].filter(Boolean).map(cleanName).join(' › ')}</p>
                </div>
                <button class="modal-close" onclick="closeDetailModal()">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>

            <div class="modal-body">
                <!-- Left: Large Smiley Plot -->
                <div class="modal-plot-section">
                    ${curveSvg('modal-curve')}
                </div>

                <!-- Right: All Statistics -->
                <div class="modal-stats-section">
                    <!-- Status Hero -->
                    <div class="modal-status-hero ${status}">
                        <div class="status-label">${status.charAt(0).toUpperCase() + status.slice(1)}</div>
                        <div class="status-detail">Damage ${pct(data.damage)}% | Significance ${n(data.significance).toFixed(1)}</div>
                    </div>

                    <!-- Stats Grid -->
                    <div class="modal-stats-grid">
                        <div class="modal-stat-group">
                            <h4>Damage Metrics</h4>
                            <div class="stat-rows">
                                <div class="stat-row"><span>Observed</span><span>${pct(data.damage)}%</span></div>
                                <div class="stat-row"><span>Model Damage</span><span>${pct(data.map_damage)}%</span></div>
                                <div class="stat-row"><span>Significance</span><span>${n(data.significance).toFixed(2)}</span></div>
                                <div class="stat-row"><span>Model Significance</span><span>${n(data.map_significance).toFixed(2)}</span></div>
                            </div>
                        </div>

                        <div class="modal-stat-group">
                            <h4>Model Parameters</h4>
                            <div class="stat-rows">
                                <div class="stat-row"><span>A (amplitude)</span><span>${n(data.map_A).toFixed(4)}</span></div>
                                <div class="stat-row"><span>q (rate)</span><span>${n(data.map_q).toFixed(4)}</span></div>
                                <div class="stat-row"><span>φ (concentration)</span><span>${n(data.map_phi).toFixed(4)}</span></div>
                                <div class="stat-row"><span>c (background)</span><span>${n(data.map_c).toFixed(4)}</span></div>
                            </div>
                        </div>

                        <div class="modal-stat-group">
                            <h4>Read Statistics</h4>
                            <div class="stat-rows">
                                <div class="stat-row"><span>N Reads</span><span>${fmt(data.n_reads)}</span></div>
                                <div class="stat-row"><span>N Alignments</span><span>${fmt(data.n_alns)}</span></div>
                                <div class="stat-row"><span>Read Length (mean)</span><span>${n(data.read_length_mean).toFixed(1)}</span></div>
                                <div class="stat-row"><span>Read Length (std)</span><span>${n(data.read_length_std).toFixed(1)}</span></div>
                                <div class="stat-row"><span>Aligned Length</span><span>${n(data.read_aligned_length).toFixed(1)}</span></div>
                                <div class="stat-row"><span>GC Content</span><span>${n(data.gc_content).toFixed(1)}%</span></div>
                            </div>
                        </div>

                        <div class="modal-stat-group">
                            <h4>Alignment Quality</h4>
                            <div class="stat-rows">
                                <div class="stat-row"><span>Alignment Score</span><span>${n(data.read_aln_score).toFixed(1)}</span></div>
                                <div class="stat-row"><span>Edit Distance</span><span>${n(data.edit_distances).toFixed(2)}</span></div>
                                <div class="stat-row"><span>ANI (mean)</span><span>${n(data.read_ani_mean).toFixed(1)}%</span></div>
                                <div class="stat-row"><span>ANI (std)</span><span>${n(data.read_ani_std).toFixed(4)}</span></div>
                            </div>
                        </div>

                        <div class="modal-stat-group">
                            <h4>Coverage</h4>
                            <div class="stat-rows">
                                <div class="stat-row"><span>Mean Coverage</span><span>${n(data.coverage_mean).toFixed(2)}x</span></div>
                                <div class="stat-row"><span>Truncated</span><span>${n(data.coverage_mean_trunc).toFixed(2)}x</span></div>
                                <div class="stat-row"><span>Covered Mean</span><span>${n(data.coverage_covered_mean).toFixed(2)}x</span></div>
                                <div class="stat-row"><span>Bases Covered</span><span>${fmt(data.bases_covered)}</span></div>
                                <div class="stat-row"><span>Max Covered</span><span>${fmt(data.max_covered_bases)}</span></div>
                            </div>
                        </div>

                        <div class="modal-stat-group">
                            <h4>Reference & Breadth</h4>
                            <div class="stat-rows">
                                <div class="stat-row"><span>Reference Length</span><span>${fmt(data.reference_length)}</span></div>
                                <div class="stat-row"><span>Breadth</span><span>${pct(data.breadth)}%</span></div>
                                <div class="stat-row"><span>Expected Breadth</span><span>${pct(data.exp_breadth)}%</span></div>
                                <div class="stat-row"><span>Breadth/Exp Ratio</span><span>${n(data.breadth_exp_ratio).toFixed(2)}</span></div>
                                <div class="stat-row"><span>Norm Entropy</span><span>${n(data.norm_entropy).toFixed(4)}</span></div>
                                <div class="stat-row"><span>Norm Gini</span><span>${n(data.norm_gini).toFixed(4)}</span></div>
                                <div class="stat-row"><span>Cov Evenness</span><span>${n(data.cov_evenness).toFixed(4)}</span></div>
                            </div>
                        </div>
                    </div>

                    <!-- Full Taxonomy -->
                    <div class="modal-taxonomy-section">
                        <h4>Full Taxonomy</h4>
                        <div class="taxonomy-grid">
                            <div class="tax-item"><span class="rank">Domain</span><span class="name">${cleanName(data.domain)}</span></div>
                            <div class="tax-item"><span class="rank">Phylum</span><span class="name">${cleanName(data.phylum)}</span></div>
                            <div class="tax-item"><span class="rank">Class</span><span class="name">${cleanName(data.class_)}</span></div>
                            <div class="tax-item"><span class="rank">Order</span><span class="name">${cleanName(data.order_)}</span></div>
                            <div class="tax-item"><span class="rank">Family</span><span class="name">${cleanName(data.family)}</span></div>
                            <div class="tax-item"><span class="rank">Genus</span><span class="name">${cleanName(data.genus)}</span></div>
                            <div class="tax-item full-width"><span class="rank">Species</span><span class="name">${cleanName(data.species)}</span></div>
                        </div>
                    </div>

                    <!-- Reference -->
                    <div class="modal-reference">
                        <span class="ref-label">Reference ID:</span>
                        <code>${data.reference}</code>
                    </div>
                </div>
            </div>
        </div>
    `;

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';

    // Render the modal smiley plot
    damageCurve(data, '#modal-curve');

    // Close on escape key
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            closeDetailModal();
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);

    // Close on overlay click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeDetailModal();
        }
    });
};

window.closeDetailModal = function() {
    const modal = document.getElementById('detail-modal');
    if (modal) {
        modal.classList.remove('open');
        document.body.style.overflow = '';
    }
};
