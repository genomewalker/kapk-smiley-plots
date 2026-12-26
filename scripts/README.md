# Kap København figure explorer

Serve the checkout over HTTP. Opening the HTML directly from a filesystem blocks the data requests.

    python3 -m http.server 8080 --bind 127.0.0.1
    python3 scripts/check_preview.py http://127.0.0.1:8080/

The browser check uses Python Playwright with Chromium installed. The site itself needs no Python runtime or build service. The browser reads the committed files from mags/v3. The polished MAG downloads are separate from the raw AMBER bins.

## Rebuilding the exports

Use Python 3.12 with openpyxl and Pillow. Use the same publication replay for all inputs. Keep assertions enabled.

    python3 scripts/export_figure7.py REPLAY FIGURE WORK
    python3 scripts/export_damage.py REPLAY SECTION
    python3 scripts/export_pangenome.py TABLES
    python3 scripts/export_amino_acids.py SUPPLEMENTARY-DATA-1
    python3 scripts/export_agent_files.py
    git diff --stat -- mags/v3

REPLAY is the extracted v3 data directory with frozen/plot, expected, data/genomes and supplement-inputs. FIGURE is the Figure-7 output directory with the final PDF, caption and three bin32 PDBs. WORK is the same replay’s plot/work directory with projection tables, outlined renders, stick layers and PyMOL logs. The monomer projections use the crop coordinates from those logs. SECTION contains the exact amber-independent and smiley-internal control exports and their SHA256SUMS. The scripts use the publication input files and locally retained calibration results. The public website alone does not include every upstream intermediate.

The Figure 7 exporter checks the 21 polished FASTA hashes, 210 pair identities, the 381-contig coordinate system, counts across 3,815 windows and projected sites. The order of the inner 19 identity tracks follows the tree. The outer track is the original long-unmerged bin_93. The downloadable legend uses the full length of bin_32 for the coverage percentages. Window colours still require half the unmasked reference bases to align. The matrix averages alignment directions. The displayed per-genome fraction converts the reciprocal callable percentage to a fraction of full length using the genome’s ACGT count.

The damage exporter reads end-specific counts, checks first-position and pooled interior denominators against the supplementary workbook and derives contig statistics from the downloadable sequences. Damage-profiles.tsv holds the 37 profiles, one row per genome, library, method, end and position. The pooled long-library AMBER profile sums counts across S13, S16 and S17. The four matched analyses share a different mapping protocol. Their results should be compared within a method. Damage is an observed mismatch frequency and carries no direct calendar calibration.

The /beast/ address redirects to /clock/, which shows the four clock models. The current raw FASTAs are under mags/data/assemblies.

## Genome catalogue

The /mags/#community view lists all 185 unpolished bins. The /mags/#genomes tab shows the assemblies and DNA damage of the two polished Methanoflorens genomes. The key combines the assembly and bin identifiers. The two original runs produced 53 and 132 bins. They overlap in sediment provenance.

    python3 scripts/export_community.py "$WF/bins.tsv" "$GENOMES" --catalogue "$WF/catalogue.tsv" --workbook "$TABLES/sup_table_7.xlsx"
    python3 scripts/export_authentication.py "$TABLE26"
    python3 scripts/check_preview.py http://127.0.0.1:17874/

WF is the paper repository’s wf/binning directory. GENOMES contains the uniquely named inputs staged by catalogue.py. TABLES holds the regenerated workbooks and TABLE26 the output from wf/stasis/section5/metadmg. The export validates each raw sequence file against the SHA-256 manifest. The community catalogue shows AMBER terminal frequencies and fitted amplitudes from the binning runs. The separate damage profiles use the libraries and references specified for each analysis. Figure 7 panel A also reports the extended bin_93 sensitivity estimate.
