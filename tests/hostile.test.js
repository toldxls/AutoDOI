var ROOT = require('path').resolve(__dirname, '..');
// Files and pasted text built to stall or exhaust the reader: each is a few hundred bytes that once ran forever, for minutes, or out
// of memory.  The page reads files on its main thread, so a stall freezes the tab.  Each case runs in a process of its own with a time
// limit, so a regression is a failed check, not a suite that never ends.
var path = require('path'), zlib = require('zlib'), cp = require('child_process');
var LIMIT_MS = 15000;

function pdf(objs) { // objs: whole "n 0 obj … endobj" texts
  var parts = [Buffer.from('%PDF-1.5\n')];
  objs.forEach(function (o) { parts.push(Buffer.isBuffer(o) ? o : Buffer.from(o, 'latin1'), Buffer.from('\n')); });
  parts.push(Buffer.from('trailer << /Root 1 0 R >>\n%%EOF\n'));
  return new Uint8Array(Buffer.concat(parts));
}
function stream(num, dict, data) { data = Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1'); return Buffer.concat([Buffer.from(num + ' 0 obj << ' + dict + ' /Length ' + data.length + ' >> stream\n'), data, Buffer.from('\nendstream endobj')]); }
var PAGE = ['1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj', '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
  '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj'];
function zip(entries, lie) { // entries: [{name, data, dup}]; dup: the entry points at the first one's packed bytes; lie: every entry declares size 0
  var locals = [], central = [], off = 0, firstOff = 0, firstC = null;
  entries.forEach(function (e, i) {
    var nm = Buffer.from(e.name), comp = firstC;
    if (!e.dup) {
      comp = zlib.deflateRawSync(e.data, { level: 9 });
      var lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(nm.length, 26);
      if (i === 0) { firstOff = off; firstC = comp; }
      locals.push(lh, nm, comp);
    }
    var ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(lie ? 0 : e.data.length, 24); ch.writeUInt16LE(nm.length, 28);
    ch.writeUInt32LE(e.dup ? firstOff : off, 42);
    central.push(ch, nm);
    if (!e.dup) off += 30 + nm.length + comp.length;
  });
  var cd = Buffer.concat(central), eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat(locals.concat([cd, eocd])));
}
var DOC = function (body) { return '<?xml version="1.0"?><w:document xmlns:w="x"><w:body>' + body + '</w:body></w:document>'; };
var ended = function (fn) { try { fn(); return 'read'; } catch (e) { return 'refused: ' + e.message; } }; // either way it came back

// name: [what it is, function returning something JSON can carry, what that must be (a value, or a function of it)]
var CASES = {
  'pdf-width-range': ['a font width range that starts past 2^53, where "c++" never moves', function (D) {
    var big = '100000000000000000000';
    return ended(function () { D.readPdf(pdf(PAGE.concat(['4 0 obj << /Type /Font /Subtype /Type0 /BaseFont /X /Encoding /Identity-H /DescendantFonts [ << /Type /Font /Subtype /CIDFontType2 /W [ ' + big + ' ' + big + ' 500 ] >> ] >> endobj', stream(5, '', 'BT /F1 12 Tf (ab) Tj ET')]))); });
  }, function (v) { return /^(read|refused)/.test(v); }],
  'pdf-unicode-range': ['a ToUnicode range of nine-byte codes', function (D) {
    return ended(function () { D.readPdf(pdf(PAGE.concat(['4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 6 0 R >> endobj', stream(5, '', 'BT /F1 12 Tf (ab) Tj ET'), stream(6, '', '1 beginbfrange <FFFFFFFFFFFFFFFFFF> <FFFFFFFFFFFFFFFFFF> <0041> endbfrange')]))); });
  }, function (v) { return /^(read|refused)/.test(v); }],
  'pdf-unicode-ranges': ['50,000 ToUnicode ranges of 65,536 codes each', function (D) {
    return ended(function () { D.readPdf(pdf(PAGE.concat(['4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 6 0 R >> endobj', stream(5, '', 'BT /F1 12 Tf (ab) Tj ET'), stream(6, '', '50000 beginbfrange ' + new Array(50001).join('<0000> <FFFF> <0041> ') + 'endbfrange')]))); });
  }, function (v) { return /^(read|refused)/.test(v); }],
  'pdf-object-stream-offset': ['an object stream whose first object is a quadrillion bytes before its start', function (D) {
    return ended(function () { D.readPdf(pdf([stream(1, '/Type /ObjStm /N 1 /First -1000000000000000', '5 0\n')])); });
  }, function (v) { return /^(read|refused)/.test(v); }],
  'pdf-run-length': ['run-length coding stacked four deep: 1,000 bytes that unpack to 16 billion', function (D) {
    return ended(function () { return new D.Pdf(pdf([stream(1, '/Type /ObjStm /N 0 /First 0 /Filter [/RunLengthDecode /RunLengthDecode /RunLengthDecode /RunLengthDecode]', Buffer.alloc(1000, 0x81))])); });
  }, function (v) { return /^refused: .*unpack/.test(v); }],
  'docx-list-number': ['a list numbered in roman numerals from 100,000,000,000', function (D) {
    var numbering = '<w:numbering xmlns:w="x"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="100000000000"/><w:numFmt w:val="upperRoman"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';
    var body = '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>x</w:t></w:r></w:p>';
    return D.docxLayout(zip([{ name: 'word/document.xml', data: Buffer.from(DOC(body)) }, { name: 'word/numbering.xml', data: Buffer.from(numbering) }])).blocks[0].label.text;
  }, '100000000000.'],
  'docx-shared-entries': ['four pictures that declare no size and share one packed stream of 40 MB', function (D) {
    var big = Buffer.alloc(40 * 1024 * 1024, 0x20), es = [{ name: 'word/media/0.png', data: big }];
    for (var i = 1; i < 4; i++) es.push({ name: 'word/media/' + i + '.png', data: big, dup: true });
    es.push({ name: 'word/document.xml', data: Buffer.from(DOC('<w:p><w:r><w:t>x</w:t></w:r></w:p>')) });
    return ended(function () { D.docxLayout(zip(es, true)); });
  }, 'refused: the file would unpack to more than 64 MB, which no manuscript does'],
  'docx-entity-and-part-names': ['a character number past Unicode\'s last, and pictures whose parts are named for an object\'s own members', function (D) {
    var refs = '<w:p><w:r><w:t>References</w:t></w:r></w:p><w:p><w:r><w:t>Abel, A. (2001) A title about kernite&#1114112;&#x110000;. Journal of Things, 12, 100-110.</w:t></w:r></w:p>';
    var read = D.readDocx(zip([{ name: 'word/document.xml', data: Buffer.from(DOC(refs)) }])).refs;
    var rels = '<Relationships><Relationship Id="rId9" Target="/constructor"/><Relationship Id="rId8" Target="/__proto__"/></Relationships>';
    var body = '<w:p><w:r><w:drawing><wp:extent cx="12700" cy="12700"/><a:blip r:embed="rId9"/></w:drawing></w:r><w:r><w:drawing><a:blip r:embed="rId8"/></w:drawing></w:r></w:p>';
    var lay = D.docxLayout(zip([{ name: 'word/document.xml', data: Buffer.from(DOC(body)) }, { name: 'word/_rels/document.xml.rels', data: Buffer.from(rels) }]));
    return [read.length, /kernite\. Journal/.test(read[0] || ''), Object.keys(lay.media || {}).length, Object.keys(Object.prototype).length].join(',');
  }, '1,true,0,0'],
  'ris-initials': ['an author line of forty initials and a character that fits no name', function (D, P) {
    return P.parse('TY  - JOUR\nAU  - Smith, ' + new Array(41).join('A.') + '!\nTI  - T\nER  - \n').records.length;
  }, 1],
  'bibtex-xdata': ['two entries that each inherit from the other 200 times over', function (D, P) {
    return P.parse('@article{a, title={T}, xdata={' + new Array(201).join('b,') + '}}\n@article{b, title={U}, year={1999}, xdata={' + new Array(201).join('a,') + '}}\n').records.map(function (r) { return r.title[0]; }).join('|');
  }, 'T|U'],
  'bibtex-xdata-still-inherits': ['xdata inheritance itself: a field comes from the parent, and from the parent\'s parent', function (D, P) {
    var recs = P.parse('@article{a, title={T}, xdata={b}}\n@xdata{b, journal={J}, xdata={c}}\n@xdata{c, publisher={Pub}, journal={Other}}\n@article{d, title={V}, xdata={b}}\n').records;
    return recs.map(function (r) { return [r.title[0], (r['container-title'] || [])[0] || '', r.publisher || ''].join('/'); }).join('|');
  }, 'T/J/Pub|V/J/Pub'],
  'type-names': ['a record type and a citation key named for an object\'s own members', function (D, P) {
    var a = P.parse('%0 constructor\n%T A title\n%A Smith, J.\n').records[0], b = P.parse('@constructor{k, title={A title}, author={Smith, J.}}').records[0];
    P.parse('@article{__proto__, title={T}, year={2020}}\n@article{x, title={U}, crossref={constructor}, xdata={__proto__,fields,key}}\n@string{__proto__ = "z"}\n@article{y, __proto__ = {q}, constructor = {q}, title = constructor}');
    return [typeof a.type, typeof b.type, ({}).title, ({}).fields, Object.keys(Object.prototype).length].join(',');
  }, 'string,string,,,0'],
  // Slow, not endless: each of these took seconds for a few hundred kilobytes and four times as long for twice as much
  'pdf-object-stream-shared': ['an object stream of 40,000 entries that all name one array of 40,000 numbers', function (D) {
    var n = 40000, head = new Array(n + 1).join('1 0 '), raw = Buffer.from(head + '[' + new Array(n + 1).join('1 ') + ']');
    return ended(function () { D.readPdf(pdf([stream(1, '/Type /ObjStm /N ' + n + ' /First ' + head.length + ' /Filter /FlateDecode', zlib.deflateSync(raw))])); });
  }, function (v) { return /^(read|refused)/.test(v); }],
  'docx-open-paragraphs': ['300,000 paragraphs that are opened and never closed', function (D) {
    return ended(function () { D.readDocx(zip([{ name: 'word/document.xml', data: Buffer.from(DOC('References' + new Array(300001).join('<w:p>'))) }])); });
  }, 'refused: the Word document is damaged: its markup is left open in too many places'],
  'docx-open-runs': ['one paragraph of 300,000 runs that are opened and never closed', function (D) {
    return ended(function () { D.readDocx(zip([{ name: 'word/document.xml', data: Buffer.from(DOC('<w:p>' + new Array(300001).join('<w:r>') + '</w:p>')) }])); });
  }, 'refused: the Word document is damaged: its markup is left open in too many places'],
  'docx-open-instructions': ['400,000 processing instructions that are opened and never closed, in the viewer', function (D) {
    return ended(function () { D.docxLayout(zip([{ name: 'word/document.xml', data: Buffer.from(DOC('<w:p><w:r><w:t>x</w:t></w:r></w:p>') + new Array(400001).join('<?')) }])); });
  }, 'refused: the Word document is damaged: its markup is left open in too many places'],
  'docx-a-few-open-marks': ['a document with a stray "<?" and "<!" is still read, as before', function (D) {
    var refs = '<w:p><w:r><w:t>References</w:t></w:r></w:p><w:p><w:r><w:t>Abel, A. (2001) A title about kernite. Journal of Things, 12, 100-110.</w:t></w:r></w:p>';
    return D.readDocx(zip([{ name: 'word/document.xml', data: Buffer.from(DOC(refs) + '<? <!') }])).refs.length;
  }, 1],
  'ris-long-runs': ['RIS fields holding 400,000 dots, letters, "<" or spaces in a row', function (D, P) {
    var run = function (c) { return new Array(400001).join(c); };
    return [P.parse('TY  - JOUR\nTI  - T\nDO  - 10.1234/' + run('.') + 'x\nER  - \n'), P.parse('TY  - JOUR\nTI  - T\nSN  - 1' + run('a') + '1\nER  - \n'), P.parse('TY  - JOUR\nTI  - ' + run('<') + '\nER  - \n'), P.parse('TY  - JOUR\nTI  - a' + run(' ') + 'b\nSP  - 1' + run(' ') + '2\nER  - \n')].map(function (x) { return x.records.length; }).join(',');
  }, '1,1,1,1'],
  'bibtex-open-comments': ['80,000 comment lines whose brace is never closed', function (D, P) {
    return P.parse(new Array(80001).join('@comment{\n') + '@article{k, title={T}, year={2020}}\n').records.length;
  }, function (v) { return v === 0 || v === 1; }],
  'split-short-lines': ['a list of 12,000 four-letter lines, and a DOI followed by 400,000 dots', function (D, P, C, S) {
    return [S.splitReferences(new Array(12001).join('abcd\n'), 'lines').length, S.splitReferences('Smith J. A title. 10.1234/' + new Array(400001).join('.') + 'x', 'auto').length].join(',');
  }, function (v) { return /^\d+,\d+$/.test(v); }],
  'formula-run': ['an all-capitals title holding one "formula" of 8,000 letters', function (D, P, C) {
    C.fromAllCaps('STUDY OF ' + new Array(8001).join('C') + '2 IN ROCKS', 'the study rocks');
    return Math.round(process.memoryUsage().heapUsed / 1048576) < 120;
  }, true]
};

if (process.argv[2] === '--case') { // the child: one case, its value on stdout
  var D = require(path.join(ROOT, 'documents.js')), P = require(path.join(ROOT, 'parsers.js')), C = require(path.join(ROOT, 'sentencecase.js')), S = require(path.join(ROOT, 'splitter.js'));
  var v = CASES[process.argv[3]][1](D, P, C, S);
  process.stdout.write('VALUE ' + JSON.stringify(v === undefined ? null : v) + '\n');
} else {
  var pass = 0, fail = 0;
  Object.keys(CASES).forEach(function (name) {
    var t0 = Date.now(), res = cp.spawnSync(process.execPath, ['--max-old-space-size=1024', __filename, '--case', name], { encoding: 'utf8', timeout: LIMIT_MS, killSignal: 'SIGKILL' });
    var m = /^VALUE (.*)$/m.exec(res.stdout || ''), got = m ? JSON.parse(m[1]) : undefined, want = CASES[name][2];
    var why = res.error && res.error.code === 'ETIMEDOUT' ? 'still running after ' + LIMIT_MS / 1000 + ' s' : res.status !== 0 ? 'ended with ' + (res.signal || 'exit ' + res.status) + ': ' + String(res.stderr || '').split('\n').filter(function (l) { return /Error|heap|stack/i.test(l); })[0] : !(typeof want === 'function' ? want(got) : got === want) ? 'got ' + JSON.stringify(got) : '';
    if (why) { fail++; console.log('FAIL ' + CASES[name][0] + ' (' + name + ')\n   ' + why); } else pass++;
    if (!why && Date.now() - t0 > 5000) console.log('note ' + name + ' took ' + (Date.now() - t0) + ' ms');
  });
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exitCode = fail ? 1 : 0;
}
