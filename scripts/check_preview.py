"""Focused interactions on a locally served checkout. Run with Python Playwright.

usage: check_preview.py URL [WIDTH ...]. The default widths are 1400 and 390 pixels.
"""

from playwright.sync_api import sync_playwright
from urllib.parse import urljoin
import sys

base = sys.argv[1].rstrip("/") + "/"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in [int(w) for w in sys.argv[2:]] or [1400, 390]:
        page = browser.new_page(viewport={"width": width, "height": 920})
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        ready = "body[data-panel=%s][data-ready]"
        fits = "document.documentElement.scrollWidth <= innerWidth"

        def tab(name):
            page.locator(f'.tabs a[href="#{name}"]').click()
            page.wait_for_selector(ready % name)
            assert page.evaluate(fits), name

        page.goto(base + "mags/#community", wait_until="domcontentloaded")
        page.wait_for_selector(ready % "community")
        assert page.evaluate(fits)
        page.wait_for_function("document.querySelector('#catalogue').innerText.includes('Unclassified Bacteria')")
        assert "Not classified" in page.inner_text("#catalogue")
        page.locator('.views a[href="#figure"]').click()
        page.wait_for_selector(ready % "comparison")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("#tree [data-tip]").count() == 21
        assert page.locator("#matrix rect[data-a]").count() == 441
        assert page.locator("#mean").inner_text() == "99.17%"
        page.locator('#tree [data-tip="bin_93"]').click()
        assert "99.61%" in page.locator("#pair").inner_text()
        page.locator('#matrix [data-a="CH1"][data-b="TP1"]').click()
        assert (
            page.input_value("#first") == "CH1" and page.input_value("#second") == "TP1"
        )
        page.locator("#swap").click()
        assert page.input_value("#first") == "TP1"
        page.locator("#logan").uncheck()
        assert page.locator("#map svg g").count() == 11
        page.locator("#resetmap").click()
        assert page.locator("#map svg g").count() == 47
        tab("variation")
        page.fill("#win", "3815")
        page.press("#win", "Tab")
        assert "k141_119247" in page.inner_text("#window")
        page.locator("#prev").click()
        assert page.input_value("#win") == "3814"
        bounds = page.locator("#ring").bounding_box()
        page.locator("#ring").click(
            position={"x": bounds["width"] * 0.8, "y": bounds["height"] * 0.5}
        )
        assert 800 < int(page.input_value("#win")) < 1100
        tab("genes")
        assert page.locator("#gene h2").inner_text() == "TyrRS"
        assert "outside bin_32" in page.inner_text("#site")
        assert page.locator("#aaList button").count() == 2079
        assert page.locator("#stategraph [data-i]").count() == 74
        assert "316,113" in page.inner_text("#states")
        page.locator("#geneRing").click()
        page.wait_for_selector(ready % "variation")
        assert "k141_72789" in page.inner_text("#window")
        page.locator("#window a").first.click()
        page.wait_for_selector(ready % "genes")
        assert "k141_72789" in page.inner_text("#gene")
        page.locator("#quick a", has_text="MtrC").click()
        page.wait_for_function("gene.short === 'MtrC'")
        assert page.locator("#model button").count() == 37
        page.locator("#model button").first.focus()
        page.keyboard.press("Enter")
        assert "Mtr" in page.inner_text("#gene h2")
        page.locator("#quick a", has_text="MtrG").click()
        page.wait_for_function("gene.short === 'MtrG'")
        assert "The modern genomes match" in page.inner_text(".verdict")
        page.fill("#aaSearch", "K01866")
        assert page.locator("#aaList button").count() == 1
        page.locator("#aaList button").click()
        assert page.locator("#gene h2").inner_text() == "TyrRS"
        page.locator('.calls [data-col="0"]').first.click()
        assert "Position 29" in page.inner_text("#site")
        page.locator('#residues .tap').first.focus()
        page.keyboard.press("ArrowRight")
        assert "Position 37" in page.inner_text("#site")
        for link, verdict, rows in [
            ("k141_64947_24", "No variation", 20),
            ("k141_72789_24", "bin_93 differs at positions 81", 20),
            ("k141_64947_15", "Not compared", None),
        ]:
            page.goto(base + "mags/#gene/" + link)
            page.wait_for_function("t=>document.querySelector('.verdict')?.innerText.includes(t)", arg=verdict)
            assert rows is None or page.locator(".coverage svg").count() == rows
        page.goto(base + "mags/#gene/Mch")
        page.wait_for_function("gene.short === 'Mch'")
        assert page.evaluate(fits)
        for link, text, where in [
            ("pair/CH1/TP1", "Chersky", "#pairFirst"),
            ("window/915", "k141", "#window"),
            ("gene/TyrRS/29", "Position 29", "#site"),
        ]:
            page.goto(base + "mags/#" + link)
            page.wait_for_function(
                "([w,t])=>document.body.dataset.ready&&document.querySelector(w).innerText.includes(t)",
                arg=[where, text],
            )
            assert page.evaluate("location.hash") == "#" + link
        assert page.input_value("#first") == "CH1"
        tab("names")
        assert page.locator(".names tbody tr").count() == 22
        tab("genomes")
        assert page.locator("#controls tbody tr").count() == 5
        assert page.locator("#amplitudes tbody tr").count() == 4
        assert "0.284" in page.text_content("#sensitivity")
        assert "1,807,306 bp" in page.inner_text("#assembly")
        assert "866,507 bp" in page.inner_text("#assembly")
        assert "35.63%" in page.inner_text("#smileys")
        assert "32.18%" in page.inner_text("#smileys")
        assert page.locator("#smileys circle").count() == 100
        assert page.locator("#focal tbody tr").count() == 11
        for mode in ["internal", "heldout", "polished", "raw", "amber_interior"]:
            page.select_option("#approach", mode)
            for lib in ["S13", "S16", "S17", "pool"]:
                page.select_option("#library", lib)
                assert "NaN" not in page.inner_text("#smileys")
                assert page.locator("#focal tbody tr").count() == 11
                assert page.locator("#smileys svg").count() == 2
        page.locator("#rank").focus()
        page.keyboard.press("End")
        assert "position 25" in page.inner_text("#smileys")
        if width == 1400:
            from xml.etree import ElementTree as ET

            with page.expect_download() as save:
                page.click("#saveplots")
            plot = ET.parse(save.value.path())
            assert len(plot.findall(".//{http://www.w3.org/2000/svg}circle")) == 100
            assert "32.54%" in page.locator("#methodtable").text_content()
            assert "32.60%" in page.locator("#methodtable").text_content()
            downloads = page.locator("a[download]").evaluate_all(
                "links=>links.map(a=>a.href)"
            )
            assert all(page.request.head(link).ok for link in downloads)
            assert page.request.head(urljoin(base, "mags/v3/MCM.pdb")).ok
            print("Downloads checked", len(downloads))
        page.locator('.views a[href="#community"]').click()
        page.wait_for_selector("#catalogue button")
        for group, n, high, ancient, target, bp in [
            ("119_50", 53, 9, 17, "bin_32", "1,807,306"),
            ("long_unmerged", 132, 32, 1, "bin_93", "866,507"),
        ]:
            page.locator(f'#assemblies [data-group="{group}"]').click()
            assert page.locator("#catalogue button").count() == n
            if not page.locator("#filterset").is_visible():
                page.locator("#filters").click()
            page.select_option("#quality", "High")
            assert page.locator("#catalogue button").count() == high
            page.select_option("#quality", "")
            page.select_option("#status", "ancient")
            assert page.locator("#catalogue button").count() == ancient
            page.select_option("#status", "")
            for name, length in [(target, bp)] + (
                [("bin_32", "3,570,309")] if n == 132 else []
            ):
                page.fill("#search", name)
                assert page.locator("#catalogue button").count() == 1
                page.locator("#catalogue button").click()
                details = page.locator("#record" if width == 1400 else ".inline-record")
                assert length + " bp" in details.inner_text()
                link = details.locator("a[download]").get_attribute("href")
                assert link == f"data/assemblies/{group}__{name}.fa.gz"
                assert page.request.head(urljoin(base, "mags/" + link)).ok
                assert details.locator("table.ends td").last.is_visible()
                assert page.evaluate(
                    "document.documentElement.scrollWidth <= innerWidth"
                )
                page.fill("#search", "")
        page.goto(base + "mags/#bin/long_unmerged__bin_93")
        page.wait_for_function("document.querySelector('#catalogue .selected')?.innerText.includes('bin_93')")
        page.goto(base + "clock/#F27")
        assert page.locator("#tabs [aria-pressed=true]").inner_text() == "Both ages estimated (F27)"
        assert "1.39 (0.24–2.67)" in page.inner_text("#clock")
        page.goto(base + "help.html")
        assert page.locator("main svg").count() == 2
        assert "at least 134 reads" in page.inner_text("main")
        assert page.evaluate(fits)
        page.goto(base)
        assert page.evaluate(fits)
        if width == 1400:
            catalog = page.request.get(base + "catalog.json").json()
            assert len(catalog["files"]) == 17
            for item in catalog["files"]:
                path = item["url"].removeprefix(catalog["url"])
                head = page.request.head(base + path)
                assert head.ok and int(head.headers["content-length"]) == item["bytes"], path
            guide = page.request.get(base + "llms.txt").text()
            assert all(item["url"] in guide for item in catalog["files"])
        assert not errors, errors
        print(width, "px passed")
        page.close()
