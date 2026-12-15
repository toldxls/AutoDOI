# AutoDOI

Turn messy references into clean ones. Paste a reference list in any style and get it back matched to Crossref, formatted in APA, Vancouver, Chicago or any of 10,000 journal styles, or exported as RIS, EndNote or BibTeX. Or start from a DOI, a title, or an ISBN.

**Use it:** https://toldxls.github.io/AutoDOI/

Everything runs in your browser. Nothing is stored on a server and there is no tracking. What you look up (an identifier, or the text of a reference) goes only to the public scholarly services that answer it: Crossref, doi.org and the registration agency it forwards a DOI to (DataCite, mEDRA, JaLC or the EU Publications Office), OpenAlex, Unpaywall, Europe PMC, Open Library and the NLM Catalog. The page also loads files that carry none of your input: fonts from Google Fonts, the citation engine from jsDelivr, and journal styles and abbreviation lists from GitHub. Install it as an app from the browser menu and it works offline once visited, journal styles you have used included; or download `index.html` and open it, which needs the `data/` folder beside it for style search and title conversion.

## The three tabs

**References → any style.** Paste one reference or a whole list, however messy, drop a `.ris`, `.enw` or `.bib` file, or drop a Word or PDF manuscript and its reference section is lifted out (a scanned PDF has no text to read). *Pick from a .docx / .pdf* shows a manuscript as it is laid out, with search, and lets you pick single references by clicking a citation in its text or an entry in its list. A line that is only a paper's title, with or without its journal and year, is looked up by title as on Find a DOI and comes back green as *Found by title* when the title matches exactly, with the other close titles listed under it to pick from. Each reference is matched against Crossref (OpenAlex as a second opinion) and graded green, amber or red by how well the record's title, year and first author appear in your text. Only green rows are ticked for export; anything unmatched stays in the list exactly as you pasted it. Rows show what differs from the record (a misspelt journal, a wrong year, missing diacritics), offer a runner-up under *Not this one?*, flag duplicates, preprints and retracted papers, and give a box to paste the right DOI. Export the list in any style, built in or searched from the 10,000 journal styles (copied, or as a Word file with hanging indents), as `.enw`, `.ris`, BibTeX or CSL JSON, or as your own text with a DOI link added to each matched line. Tick *In-text citations* to see each entry's citation form under it, and *Include DOI* to add each entry's DOI link where the style leaves it out (off by default for Annals of Carnegie Museum, whose guide has none). The order menu overrides a style's alphabetical order: as given, or by year with the newest or oldest first. The list comes back on your next visit, rebuilt from your browser's memory without new lookups, and *Copy link* gives a link that reopens it from the DOIs of the ticked rows.

**Find a DOI.** Title plus optional journal; the best matches come back with a match chip and your search words lit where they appear in each title and journal.

**DOI → reference.** Paste a DOI, doi.org link, arXiv ID, PubMed or PMC ID, ISBN, or any text containing one. You get APA 7, MLA 9, Chicago 17, Harvard (Cite Them Right), Vancouver, IEEE and Annals of Carnegie Museum, plus BibTeX, RIS and EndNote tagged, or search the [Citation Style Language](https://citationstyles.org/) repository for a journal style, rendered by citeproc-js in any of 52 languages (Settings). Under each reference is its in-text citation with its own *Copy*: parenthetical and narrative forms, Chicago's footnote, or the number for Vancouver and IEEE. Type the pages you are citing in *Cite pages* and every form takes them. *Copy* gives plain text, *Rich* keeps italics for Word and Google Docs, *Copy link* gives a URL that reopens the same reference in the same style (`?q=10.1038/nature12373&style=csl:geology`). A retracted paper carries a red **Retracted** chip and a line naming each notice, from Crossref's record with the Retraction Watch database; corrections and expressions of concern are flagged in amber. Click the title or byline of a record to edit any field, with the reference following as you type, and *Write a reference by hand* at the foot of the tab starts one from scratch for a web page or report with no DOI. *Free PDF* opens a legal open-access copy when Unpaywall or OpenAlex knows one; *Via library* appears once you set your library proxy under Settings.

The record you are working with follows you across the tabs.

## Details worth knowing

- **Titles.** The *Titles* control converts article titles to Sentence case or Title Case, keeping taxa, place names and acronyms; click a highlighted word to override it. Chemical formulas, isotopes and charges are set with real sub- and superscripts (Mg₂SiO₄, Fe³⁺, ⁴⁰Ar/³⁹Ar); turn this off under Settings if a title is misread.
- **Bookmarklet.** Drag *Cite with AutoDOI* from Settings to your bookmarks bar; clicked on a journal article it opens that article's reference in a new tab, and on any other page it opens every DOI on the page (or in the text you selected) as a list.
- **Journal abbreviations** for Vancouver and short-form styles come from the NLM Catalog, then the JabRef lists.
- **Speed.** Crossref's public pool answers one search at a time (about 2 s per reference). An email under Settings puts you in the polite pool, about three times faster; it goes only to Crossref and OpenAlex.
- **EndNote styles.** `.ens` files are a closed format and cannot be read; the CSL repository covers most of the same journals, and a checkbox narrows the search to the 261 that ship with EndNote 21. A journal missing from both can be hand-written in `citations.js`, as Annals of Carnegie Museum was (it follows the CMNH authors' guide of 6 January 2010).
- **Import into EndNote:** *File → Import → File*, option **EndNote Import** for `.enw` or **Reference Manager (RIS)** for `.ris`.
- **Caveat.** Matching is a search, not parsing. A reference with no Crossref or OpenAlex record returns the nearest wrong paper, so check the chip before importing.

## Google Sheets

`apps-script/Code.gs` and `apps-script/Citations.gs` give the same logic as custom functions: `=DOI_CITE(A2, "apa")`, `=FIND_DOI(B2, C2)`, `=REF_TO_DOI(D2)`, `=REF_TO_ENW(D2)`, `=REF_TO_RIS(D2)`, plus an export menu. Paste them into *Extensions → Apps Script*, replace the manifest with `apps-script/appsscript.json`, and set `POLITE_EMAIL` at the top of `Code.gs`. Results are cached for six hours; cells that hit the 30-second limit read `Retry` and fill on recalculation.

## Command line

The same library runs in Node 18 or newer. From a checkout:

```
node bin/autodoi.js 10.1038/nature12373 --style vancouver     # a DOI, arXiv ID, PubMed ID or ISBN in any style; --style all for every one
node bin/autodoi.js 10.1038/nature12373 --pages 55             # with the in-text citation
node bin/autodoi.js --match --style ris < references.txt       # match a pasted list at Crossref; good rows as RIS, the rest on stderr
node bin/autodoi.js --match --json < references.txt            # the records with their grades
node bin/autodoi.js --match paper.pdf                           # the reference list of a Word or PDF manuscript
```

`--email you@example.org` (or `AUTODOI_EMAIL`) uses Crossref's polite pool. `--match` splits the list as the page does (`--split lines`, `blank` or `numbered` to choose), matches each reference as the page does, prints each match as it arrives, and exits 0 when every reference matched, 1 when a lookup failed, 2 on bad usage and 3 when some stayed unmatched (their text is on stderr). `require('./citations.js')` gives the library itself: `normalize`, `format`, `formatHtml`, `inTextForms`, `matchConfidence`.

## Bugs and missing styles

Use **Report a bug** and **Request a journal style** at the foot of the page; they open a prefilled GitHub issue. The **Report it** link under a result carries its DOI, style and the last error messages. Nothing is sent unless you open the report.

## Development

Plain JavaScript, no runtime dependencies. `citations.js` holds every citation rule, `splitter.js` cuts a pasted list into references, `parsers.js` reads RIS, EndNote and BibTeX, `sentencecase.js` converts titles, `documents.js` reads a Word or PDF manuscript and lays out a Word one for the viewer; PDFs are shown by the pinned pdf.js in `vendor/`; `build.sh` inlines them into `index.html` and refreshes the Sheets copy.

```
./build.sh              # after editing any library file
npm test                # unit suites, smoke checks, syntax and version checks
npm install && npx playwright install chromium
npm run test:browser    # the built page in headless Chromium, APIs mocked, plus axe accessibility checks
npm run bench:match     # live matching benchmark against real Crossref (run when the grader or splitter changes)
```

The suites include oracles independent of this project's reading of the rules: reference examples and their in-text forms as printed by APA, Chicago, MLA, NLM and IEEE, the Carnegie guide's own examples, 600 random Crossref records of every work type run through every style with invariants and a parse-back round trip, fuzzing, and mapping checks against Crossref, OpenAlex and DataCite. CI runs everything on each push, and a weekly canary probes the real services. See `CONTRIBUTING.md` for where things live and how versions are bumped, `CHANGELOG.md` for what changed.

Journal styles and the locale are pinned to upstream commits; `tools/bump-csl-pin.sh` moves them. The page has a strict Content Security Policy, loads citeproc with an integrity hash, and passes axe in every tab in light and dark mode.

## License

MIT. See `LICENSE`.
