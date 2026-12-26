"""Write the files that let programs and AI agents read the site without a browser.

usage: python3 scripts/export_agent_files.py

Run it last, after any other export. It writes mags/v3/Proteins.tsv and
Variable-positions.tsv, then catalog.json, llms.txt, sitemap.xml and robots.txt.
It stops if a table has a column without a description.
"""
import csv, hashlib, json, pathlib

root = pathlib.Path(__file__).parents[1]
v3 = root / 'mags/v3'
base = 'https://' + (root / 'CNAME').read_text().strip() + '/'
short = {r['gene']: r['group'] for r in json.load(open(v3 / 'residues.json'))} | {'k141_25987_9': 'MtrG'}
amino = json.load(open(v3 / 'amino-acids.json'))
graph = json.load(open(v3 / 'pangenome.json'))
modern = amino['genomes']
assert graph['genomes'] == modern + ['bin_93'] and len(modern) == 19
order = {g[0]: (c['id'], g[3], g[6]) for c in graph['contigs'] for g in c['genes']}

proteins, positions = [], []
for gene, start, end, cluster, ko, note, _, aa, compared, runs, sites in amino['genes']:
    contig, strand, who = order[gene]
    none = 0
    for pos, ref, calls, b93 in sites:
        match, called = calls.count(ref), 19 - calls.count('-')
        none += not match
        positions.append([gene, short.get(gene, ''), pos, ref, b93, match, called, 'shared variable' if match else 'no modern match', *calls])
    names = [modern[i] for i in who if i < 19]
    proteins.append([gene, short.get(gene, ''), note, ko, cluster, contig, start, end, strand, aa, compared, compared - len(sites), len(sites) - none, none,
                     len(names), ','.join(names), 'yes' if 19 in who else 'no', f'{base}mags/#gene/{short.get(gene, gene)}'])
assert (len(proteins), len(positions)) == (2079, 12724)
assert [sum(p[i] for p in proteins) for i in (10, 11, 12, 13)] == [328837, 316113, 12504, 220]
def write(name, head, rows):
    with open(v3 / name, 'w', newline='') as f:
        csv.writer(f, delimiter='\t', lineterminator='\n').writerows([head, *rows])
write('Proteins.tsv', 'gene short_name annotation kegg gene_cluster contig start end strand length_aa compared all_match shared_variable no_modern_match modern_genomes_with_gene modern_genome_names in_bin_93 page'.split(), proteins)
write('Variable-positions.tsv', ['gene', 'short_name', 'position', 'bin_32', 'bin_93', 'matching', 'called', 'class', *modern], positions)

tip = {g: f'Amino acid in modern genome {g}. A hyphen means no call.' for g in modern}
files = [
 ('mags/v3/Genome-names.tsv', 'Genome names', 'Short names used on the site and in the paper, with the original name, source and BioSample of each genome.',
  {'Name': 'Short name', 'Genome or source': 'Original genome name, or the source samples for bin_32 and bin_93', 'Region': 'Region of origin', 'Source': 'Catalogue or database', 'BioSample': 'NCBI BioSample accession', 'Experimental treatment': 'Treatment recorded for the sample'}),
 ('mags/v3/Proteins.tsv', 'Proteins of bin_32', 'One row per predicted protein (2,079), with its annotation, its comparison with 19 modern genomes and the genomes that have its gene cluster.',
  {'gene': 'Gene ID in bin_32', 'contig': 'Contig of bin_32', 'short_name': 'Name used in the paper, for the 12 proteins it discusses', 'annotation': 'Predicted function. Empty when there is none', 'kegg': 'KEGG orthology number', 'gene_cluster': 'Gene cluster in the pangenome', 'start': 'First base on the contig, counted from 1', 'end': 'Last base on the contig', 'strand': '1 forward, -1 reverse', 'length_aa': 'Predicted length in amino acids', 'compared': 'Positions with a call in bin_32 and in at least one modern genome from each of Alaska, Chersky and the Tibetan Plateau. 0 means the protein could not be compared, not that it is conserved', 'all_match': 'Compared positions where every called modern genome has the bin_32 residue', 'shared_variable': 'Compared positions where some modern genomes match and others differ', 'no_modern_match': 'Compared positions where no called modern genome has the bin_32 residue', 'modern_genomes_with_gene': 'Modern genomes with this gene cluster, out of 19. The genomes are incomplete, so absence can be missing data', 'modern_genome_names': 'Their short names', 'in_bin_93': 'Whether bin_93 has the gene cluster', 'page': 'Link to the protein on the site'}),
 ('mags/v3/Variable-positions.tsv', 'Variable amino acid positions', 'One row per variable position (12,724) in the proteins of bin_32, with the residue in every genome.',
  {'gene': 'Gene ID in bin_32', 'short_name': 'Name used in the paper, if any', 'position': 'Position in the bin_32 protein, counted from 1', 'bin_32': 'Amino acid in bin_32', 'bin_93': 'Amino acid in bin_93. A hyphen means no call', 'matching': 'Modern genomes with the bin_32 residue', 'called': 'Modern genomes with a call', 'class': 'shared variable, or no modern match', **tip}),
 ('mags/v3/Supplementary-Data-1.zip', 'Supplementary Data 1', 'All 484,288 protein positions with their codons, including those that match or could not be compared, and the window tables. The README in the archive defines every table.', None),
 ('mags/v3/Pangenome-graph.zip', 'Pangenome graph', 'Nodes, edges and gene members of the pangenome graph of 21 genomes, with a README.', None),
 ('mags/v3/Tree-identity.tsv', 'Nucleotide identity', 'Pairwise nucleotide identity in percent, over the sequence that aligns between each pair. NA on the diagonal.', {'MAG': 'Genome of the row', **{g: f'Identity to {g}, in percent' for g in [*modern, 'bin_93', 'bin_32']}}),
 ('mags/v3/Tree-order.tsv', 'Genomes in tree order', 'The 21 genomes from top to bottom of the tree.',
  {'tree': 'Label in the tree file', 'tip': 'Short name', 'region': 'Region of origin', 'genome': 'Original genome name', 'sequence_sha256': 'SHA-256 of the sequence', 'qc_source': 'Genome that the CheckM2 values describe', 'completeness': 'CheckM2 completeness shown in the printed figure, in percent. For bin_93 it describes the extended genome', 'contamination': 'CheckM2 contamination shown in the printed figure, in percent', 'tree_assembly_completeness': 'CheckM2 completeness of the genome in the tree, in percent', 'tree_assembly_contamination': 'CheckM2 contamination of the genome in the tree, in percent', 'co': 'Plot colour', 'y': 'Vertical position in the printed figure'}),
 ('mags/v3/Clock.tsv', 'Clock models', 'Ages and rates from the four BEAST2 models. Medians with 95% highest posterior density intervals.',
  {'design': 'OL (main model), L, F27 or F54', 'age_prior_Ma': 'Age range allowed by the prior, in million years', 'bin_32_Ma': 'Age of bin_32, in million years', 'bin_93_Ma': 'Age of bin_93, in million years', 'P_younger_prior': 'Prior probability that bin_93 is younger than bin_32', 'P_younger_posterior': 'Posterior probability that bin_93 is younger than bin_32', **{k: 'Substitutions per site per year, × 10^-9' for k in ('background_rate', 'bin_32_rate', 'bin_93_rate')}, 'bin_32_over_background': 'Rate of the bin_32 branch divided by the background rate', 'bin_93_over_background': 'Rate of the bin_93 branch divided by the background rate'}),
 ('clock/Clock-models.zip', 'Clock model files', 'BEAST2 input for the four models, the alignment, the tree, the estimates and a table that links the sequence labels to the short names. Includes a README.', None),
 ('mags/v3/bin_32.fa.gz', 'bin_32 genome', 'Polished sequence of bin_32, 381 contigs.', None),
 ('mags/v3/bin_93.fa.gz', 'bin_93 genome', 'Polished sequence of bin_93, 489 contigs.', None),
 ('mags/v3/Contig-stats.tsv', 'Contigs of the two genomes', 'Length and base counts of the 870 contigs.', {'genome': 'bin_32 or bin_93', 'contig': 'Contig', 'length_bp': 'Length in bases', 'N': 'Masked or unknown bases', 'GC_bases': 'G and C bases'}),
 ('mags/v3/Damage-profiles.tsv', 'DNA damage of the two genomes', 'Mismatch counts at 25 positions from each fragment end. Damage frequency is events divided by eligible. Compare values within one method only.', {'genome': 'bin_32 or bin_93', 'library': 'Sequencing library', 'method': 'How the reference base was inferred', 'end': '5p (C to T) or 3p (G to A)', 'rank': 'Position from the fragment end, counted from 1', 'events': 'Mismatches', 'eligible': 'Bases that could show the mismatch'}),
 ('mags/v3/Community.tsv', 'Catalogue of 185 bins', 'Quality, taxonomy and DNA damage of the 185 unpolished bins from two assemblies. Bin numbers repeat between assemblies, so use Name as the key.',
  {'Name': 'Unique name, assembly__bin. The sequence is at mags/data/assemblies/Name.fa.gz', 'collection': 'Assembly: 119_50 or long_unmerged', 'AMBER': 'AMBER version', 'bin': 'Bin number within the assembly', 'contigs': 'Contigs', 'bp': 'Length in bases', 'completeness': 'CheckM2 completeness, in percent', 'contamination': 'CheckM2 contamination, in percent', 'model': 'CheckM2 model used', 'general': 'Completeness from the general model', 'specific': 'Completeness from the specific model', 'meets_50_10': '1 if completeness is at least 50% and contamination below 10%', 'meets_90_5': '1 if completeness is at least 90% and contamination below 5%', 'mean_coverage': 'Mean coverage', 'gc_fraction': 'GC fraction', 'AMBER_amplitude_5p': 'Fitted damage amplitude at the 5′ end', 'AMBER_amplitude_3p': 'Fitted damage amplitude at the 3′ end', 'AMBER_ct_1p': 'C to T frequency at the first 5′ position', 'AMBER_ga_1p': 'G to A frequency at the first 3′ position', 'AMBER_damage_class': 'AMBER class. It describes read patterns and is not an age', 'n50': 'N50 in bases', 'longest': 'Longest contig in bases', 'coding_density': 'Coding density', 'cds': 'Predicted genes', 'taxonomy': 'GTDB taxonomy', 'gtdb_filter': 'Reason GTDB-Tk excluded the bin', 'gunc_pass': 'GUNC result, True or False. Empty when not tested', 'gunc_level': 'Taxonomic level of the GUNC score', 'gunc_css': 'GUNC clade separation score', 'gunc_contamination_portion': 'GUNC contamination portion', 'gunc_reference_rep_score': 'GUNC reference representation score', 'sha256': 'SHA-256 of the raw sequence file'}),
 ('mags/v3/Bin-damage.tsv', 'DNA damage of the 185 bins', 'Mismatch frequency at 15 positions from each fragment end.', {'Name': 'Bin name, as in Community.tsv', 'end': '5p_CT or 3p_GA', 'position': 'Position from the fragment end, counted from 1', 'eligible_bases': 'Bases that could show the mismatch', 'mismatches': 'Mismatches', 'frequency': 'Mismatches divided by eligible bases'}),
 ('meta.parquet', 'Taxa in 22 samples', 'One row per reference genome and sample (42,904), with taxonomy, damage and coverage. The Explorer calls a taxon damaged when damage is at least 0.11, significance at least 2 and n_reads at least 134, as in the paper.',
  {'id': 'Row number, joins to freq.parquet', 'sample': 'Sample', 'reference': 'Reference genome accession', 'domain … species': 'GTDB taxonomy, in seven columns. class_ and order_ end with an underscore', 'damage': 'Estimated DNA damage, 0 to 1', 'significance': 'Damage in standard deviations from zero', 'n_reads': 'Reads', 'map_*': 'Maximum a posteriori fit: damage, significance, amplitude A, decay q, concentration phi and background c', 'breadth': 'Fraction of the reference covered', 'breadth_exp_ratio': 'Breadth divided by the breadth expected from the coverage', 'other columns': 'Read and coverage statistics. The Help page defines the ones shown in the Explorer'}),
 ('freq.parquet', 'Damage profiles of the taxa', 'One row per row of meta.parquet, with frequencies at 35 positions from each fragment end.', {'id': 'Joins to meta.parquet', 'fp1 … fp35': 'Observed C to T frequency, counted from the 5′ end', 'fm1 … fm35': 'Observed G to A frequency, counted from the 3′ end', 'dp1 … dp35': 'Fitted frequency at the 5′ end', 'dm1 … dm35': 'Fitted frequency at the 3′ end'}),
]
catalog = []
for path, title, text, columns in files:
    raw = (root / path).read_bytes()
    item = {'title': title, 'url': base + path, 'description': text, 'format': path.rsplit('.', 1)[-1] if not path.endswith('.fa.gz') else 'fasta.gz', 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}
    if path.endswith('.tsv'):
        table = list(csv.reader(raw.decode().splitlines(), delimiter='\t'))
        assert set(table[0]) == set(columns), (path, set(table[0]) ^ set(columns))
        item['rows'] = len(table) - 1
        columns = {c: columns[c] for c in table[0]}
    if columns:
        item['columns'] = columns
    catalog.append(item)

links = [
 ('mags/#gene/{gene}', 'A protein of bin_32, by gene ID or short name', 'mags/#gene/TyrRS'),
 ('mags/#gene/{gene}/{position}', 'One variable position of a protein', 'mags/#gene/TyrRS/298'),
 ('mags/#pair/{genome}/{genome}', 'Two genomes compared', 'mags/#pair/bin_32/A01'),
 ('mags/#window/{number}', 'One of 3,815 windows along bin_32', 'mags/#window/915'),
 ('mags/#bin/{Name}', 'One of the 185 bins', 'mags/#bin/long_unmerged__bin_93'),
 ('clock/#{model}', 'A clock model: OL, L, F27 or F54', 'clock/#F27'),
]
caveats = [
 'bin_32 and bin_93 are the two Kap København genomes. Bin numbers repeat between the two assemblies, so long_unmerged__bin_32 in the catalogue is a different genome.',
 'A missing call is not a match, a difference or a gene loss. The genomes are incomplete.',
 'Nucleotide identity covers only the sequence that aligns. On average, 57.9% of bin_32 aligns to each modern genome.',
 'DNA damage frequencies do not date a genome. The clock models OL and L fix bin_32 at 1.92 million years, so in those models its age is an assumption and not a result.',
 'Which of the two genomes is younger depends on the clock model. The probability that bin_93 is younger goes from 0.78 (prior) to 0.67 (posterior) in the main model OL, and from 0.78 to 0.93 in model L.',
 'A residue without a modern match is not evidence of a change in function.',
]
site = {
 'name': 'Kap København: ancient microbial communities',
 'description': 'Data and interactive views for the microbial communities of the Kap København Formation, North Greenland, and for two ancient Methanoflorens genomes compared with 19 modern relatives.',
 'url': base, 'license': 'https://creativecommons.org/licenses/by/4.0/', 'license_note': 'CC BY 4.0 covers the data on this site. Data from other sources, such as the modern genomes, keep their own terms.', 'preprint': 'https://doi.org/10.1101/2023.06.10.544454', 'code': 'https://github.com/GeoGenetics/2025-kapk-microbial', 'sequencing_reads': 'https://www.ebi.ac.uk/ena/browser/view/PRJEB55522',
 'links': [{'pattern': base + a, 'description': b, 'example': base + c} for a, b, c in links], 'caveats': caveats, 'files': catalog,
}
(root / 'catalog.json').write_text(json.dumps(site, indent=1, ensure_ascii=False) + '\n')

size = lambda n: f'{n / 1e6:.1f} MB' if n >= 1e6 else f'{max(1, round(n / 1e3))} KB'
(root / 'llms.txt').write_text(f'''# {site['name']}

> {site['description']}

The pages draw their content with JavaScript. To answer a question, read the files below instead. They are plain tables that need no login or API key. [catalog.json]({base}catalog.json) lists the same files with the meaning of every column, their size and their checksum.

## Before you use the data

{chr(10).join('- ' + c for c in caveats)}

## Files

{chr(10).join(f"- [{f['title']}]({f['url']}): {f['description']} ({f['format']}, {size(f['bytes'])})" for f in catalog)}

## Common tasks

- Find a protein: search `annotation`, `kegg` or `short_name` in Proteins.tsv, then use `gene` to get its rows in Variable-positions.tsv.
- Get every position of a protein, including those that match: use All-positions-20.tsv.gz in Supplementary-Data-1.zip.
- Compare two genomes: read their row and column in Tree-identity.tsv.
- Download a bin: take `Name` from Community.tsv and open {base}mags/data/assemblies/Name.fa.gz.
- Query the taxa: open meta.parquet with DuckDB, Polars or pandas, and join freq.parquet on `id`.

## Links to a view

{chr(10).join(f"- {b}: {base}{a} (for example {base}{c})" for a, b, c in links)}

## Pages

- [Microbial explorer]({base}explorer/): taxa and DNA damage in 22 samples
- [Genome catalogue]({base}mags/#community): the 185 bins
- [Methanoflorens]({base}mags/#figure): genomes, proteins, DNA damage and names
- [Clock models]({base}clock/): dated trees and convergence
- [Help]({base}help.html): how DNA damage and coverage are measured

## Licence

The data on this site are available under [CC BY 4.0]({site['license']}). Credit the authors, cite the preprint and say what you changed. Data from other sources, such as the modern genomes, keep their own terms.

## Source

- [Preprint]({site['preprint']}): cite this for the study
- [Analysis code]({site['code']})
- [Sequencing reads]({site['sequencing_reads']})
''')
pages = ['', 'explorer/', 'mags/', 'clock/', 'help.html', 'llms.txt', 'catalog.json']
(root / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{base}{p}</loc></url>\n' for p in pages) + '</urlset>\n')
(root / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {base}sitemap.xml\n')
print(len(catalog), 'files;', len(proteins), 'proteins;', len(positions), 'positions;', (root / 'llms.txt').stat().st_size, 'bytes in llms.txt')
