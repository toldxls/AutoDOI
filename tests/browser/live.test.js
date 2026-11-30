// The live page against the real services, no mocks: a lookup, a journal style through citeproc, the DOI finder
// and a two-reference batch.  Slow and network-dependent by design; the weekly canary runs it, not CI on push.
// Usage: node tests/browser/live.test.js        (LIVE_URL=http://127.0.0.1:8000/ to point at a local server)
var { chromium } = require('playwright');
var LIVE = process.env.LIVE_URL || 'https://toldxls.github.io/AutoDOI/';
var passed = 0, failed = 0;
function check(name, ok, detail) { if (ok) { passed++; console.log('ok   ' + name); } else { failed++; console.log('FAIL ' + name + (detail ? '\n     ' + String(detail).replace(/\s+/g, ' ').slice(0, 400) : '')); } }
(async function () {
  var browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } }), page = await ctx.newPage();
  var errors = [], failedRequests = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  // A request that failed and then succeeded when the page asked again (its own 20 s timeout and retry, a dropped connection) is the page
  // working as designed, not drift: only a failure that no later answer to the same URL made good counts.  A Content Security Policy block never recovers.
  var seq = 0, answered = {};
  page.on('response', function (r) { if (r.ok()) answered[r.url()] = ++seq; });
  page.on('requestfailed', function (r) { if (!/fonts\.g/.test(r.url())) failedRequests.push({ url: r.url(), why: (r.failure() && r.failure().errorText) || 'failed', at: ++seq }); });
  function describe(list) { return list.map(function (f) { return f.why + ' ' + f.url.slice(0, 120); }).join(' | '); } // the reason first: check() cuts the detail at 400 characters
  var t0 = Date.now();
  try {
    await page.goto(LIVE, { waitUntil: 'load', timeout: 60000 });
    check('page loads', (await page.title()) === 'AutoDOI');
    // DOI lookup: the page opens on the References tab
    await page.click('#tab-cite');
    await page.fill('#doi-input', '10.1038/nature12373'); await page.click('#doi-go');
    await page.waitForFunction(function () { return /Kucsko/.test(document.querySelector('#doi-result').textContent) && /Copy/.test(document.querySelector('#doi-result').textContent) && !/Looking/.test(document.querySelector('#doi-status').textContent); }, null, { timeout: 60000 });
    var text = await page.locator('#doi-result').textContent();
    check('Crossref lookup renders the record', /Kucsko, G\./.test(text) && /2013/.test(text) && /Nature/.test(text), text.slice(0, 200));
    // A DataCite DOI goes through doi.org's redirect to data.crosscite.org, a hop the Content Security Policy must allow (the offline suite mocks it away)
    await page.fill('#doi-input', '10.5281/zenodo.3509134'); await page.click('#doi-go');
    await page.waitForFunction(function () { var t = document.querySelector('#doi-result').textContent; return /Zenodo|zenodo/i.test(t) && !/Looking/.test(document.querySelector('#doi-status').textContent); }, null, { timeout: 60000 });
    check('a DataCite DOI resolves through doi.org under the Content Security Policy', /2019|2020|2021|2022|2023|2024|2025|2026/.test(await page.locator('#doi-result').textContent()) && !/err/.test(await page.getAttribute('#doi-status', 'class')), await page.locator('#doi-status').textContent());
    await page.fill('#doi-input', '10.1038/nature12373'); await page.click('#doi-go');
    await page.waitForFunction(function () { return /Kucsko/.test(document.querySelector('#doi-result').textContent) && !/Looking/.test(document.querySelector('#doi-status').textContent); }, null, { timeout: 60000 });
    check('no error status after the lookup', !/err/.test(await page.getAttribute('#doi-status', 'class')), await page.locator('#doi-status').textContent());
    // Vancouver needs the NLM abbreviation; wait a moment for it
    await page.selectOption('#style-select', 'vancouver');
    await page.waitForFunction(function () { return /Nature\. 2013 Aug;500/.test(document.querySelector('#doi-result').textContent); }, null, { timeout: 30000 }).catch(function () {});
    check('Vancouver renders the print issue date and the NLM journal abbreviation', /Nature\. 2013 Aug;500\(7460\):54-8\./.test(await page.locator('#doi-result').textContent()), (await page.locator('#doi-result').textContent()).slice(0, 200));
    await page.selectOption('#style-select', 'all');
    // A journal style through citeproc, with the real style index, style file, locale and engine
    await page.selectOption('#style-select', 'search');
    await page.waitForSelector('#csl-box:not([hidden])', { timeout: 30000 });
    await page.fill('#csl-search', 'nature');
    await page.waitForSelector('#csl-results .hit.style', { timeout: 60000 });
    await page.locator('#csl-results .hit.style').filter({ has: page.locator('.m', { hasText: /^nature( ·|$)/ }) }).first().click();
    await page.waitForFunction(function () { var c = document.querySelector('#doi-result .cite .text'); return c && !/Rendering/.test(c.textContent); }, null, { timeout: 60000 });
    var csl = await page.locator('#doi-result .cite').first().textContent();
    check('citeproc renders the Nature style from the pinned files', /Kucsko, G\. et al\./.test(csl) && /Nature 500, 54/.test(csl), csl.slice(0, 200));
    await page.selectOption('#style-select', 'all');
    // Find a DOI
    await page.click('#tab-find');
    await page.fill('#find-title', 'Nanometre-scale thermometry in a living cell'); await page.fill('#find-journal', 'Nature'); await page.click('#find-go');
    await page.waitForSelector('#find-results .hit', { timeout: 60000 });
    check('Find a DOI returns the paper first with a Title match chip', /10\.1038\/nature12373/.test(await page.locator('#find-results .hit').first().textContent()) && /Title match/.test(await page.locator('#find-results .hit').first().textContent()), await page.locator('#find-results').textContent());
    // Two pasted references
    await page.click('#tab-export');
    await page.selectOption('#split-mode', 'lines');
    await page.fill('#export-input', 'Kucsko, G., Maurer, P. C., Yao, N. Y., Kubo, M., Noh, H. J., Lo, P. K., Park, H., & Lukin, M. D. (2013). Nanometre-scale thermometry in a living cell. Nature, 500(7460), 54-58.\nHarris, C. R., Millman, K. J., van der Walt, S. J., et al. (2020). Array programming with NumPy. Nature, 585(7825), 357-362.');
    await page.click('#export-go');
    await page.waitForFunction(function () { return /good|matched/.test(document.querySelector('#export-status').textContent) && !document.querySelector('#export-go').disabled; }, null, { timeout: 120000 });
    var status = await page.locator('#export-status').textContent();
    check('batch matches both references against Crossref', /2 good/.test(status), status);
    check('export output holds both records', /Kucsko/.test(await page.locator('#export-output').textContent()) && /Harris/.test(await page.locator('#export-output').textContent()));
    check('no page errors', errors.length === 0, errors.join(' | '));
    var recovered = failedRequests.filter(function (f) { return answered[f.url] > f.at; }), lost = failedRequests.filter(function (f) { return !(answered[f.url] > f.at); });
    if (recovered.length) console.log('note ' + recovered.length + ' request(s) failed and succeeded on the page\'s retry: ' + describe(recovered));
    check('no failed requests to the services', lost.length === 0, describe(lost));
  } catch (e) {
    failed++; console.log('FAIL exception: ' + (e.stack || e.message)); console.log('     page errors: ' + errors.join(' | ') + '\n     failed requests: ' + describe(failedRequests));
  } finally { await browser.close(); }
  console.log(passed + ' passed, ' + failed + ' failed  (' + (Date.now() - t0) + ' ms)');
  process.exitCode = failed ? 1 : 0;
})();
