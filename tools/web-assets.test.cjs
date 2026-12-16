const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { approvedAudio, licenseText, providerHtml } = require('./web-assets.cjs');

const page = readFileSync(join(__dirname, '../src/rechtliches.html'), 'utf8');
const provider = {
  SITE_NAME: 'Test & Beispiel <Kurs>',
  SITE_ADDRESS: 'Teststraße 1\n12345 Teststadt',
  SITE_PUBLISH: 'true',
};

test('Die Rechtslinks und der Mailkontakt funktionieren auch ohne Anbieter-Variablen', () => {
  const links = readFileSync(join(__dirname, '../src/features/app/app.html'), 'utf8');
  for (const env of [{}, { SITE_PUBLISH: 'true' }, { ...provider, SITE_ADDRESS: ' ' }]) {
    const html = providerHtml(page, env);
    assert.ok(html.includes('href="mailto:mail@pajokram.de"'));
    assert.doesNotMatch(html, /Vorschau|Test &amp; Beispiel/);
    for (const id of ['impressum', 'datenschutz', 'quellen']) {
      assert.ok(links.includes('href="rechtliches.html#' + id + '"'));
      assert.ok(html.includes('id="' + id + '"'));
    }
  }
});

test('Die Seite enthält eine einzige, maskierte Anschrift und einen E-Mail-Link', () => {
  const html = providerHtml(page, provider);
  assert.doesNotMatch(html, /Vorschau/);
  assert.match(html, /Test &amp; Beispiel &lt;Kurs&gt;/);
  assert.equal(html.split(provider.SITE_ADDRESS).length, 2);
  assert.ok(html.includes('href="mailto:mail@pajokram.de"'));
});

test('Schrift-, Icon- und CSS-Lizenzen ergänzen die Angular-Ausgabe', () => {
  const text = licenseText('Angular-Test');
  assert.match(text, /^Angular-Test/);
  assert.match(text, /Inter Project Authors/);
  assert.match(text, /material-design-icons/);
  assert.match(text, /Tailwind Labs/);
  assert.doesNotMatch(text, /Entwicklungsvorschau/);
});

test('Die Audiofreigabe gilt pro Sprache und nur für nutzbare Einträge', (t) => {
  const data = mkdtempSync(join(tmpdir(), 'course-audio-'));
  t.after(() => rmSync(data, { force: true, recursive: true }));
  writeFileSync(
    join(data, 'terms.csv'),
    ['id;lang;term_text;has_audio', '1;fr;"a;b";true', '2;de;Wort;false', '3;de;;true'].join('\n'),
  );
  writeFileSync(
    join(data, 'sentences.csv'),
    [
      'id;fr;de;has_audio_fr;has_audio_de',
      '1;Au revoir;Tschüss;false;true',
      '2;Bonjour;Hallo;true;false',
      '3;;Unfertig;true;true',
    ].join('\n'),
  );
  assert.deepEqual(approvedAudio(data), new Set(['term_fr1.mp3', 'de1.mp3', 'fr2.mp3']));
});
