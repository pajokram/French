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
  SITE_EMAIL: 'kurs@example.org',
  SITE_PUBLISH: 'true',
};

test('Nur eine lokale Vorschau darf ohne Anbieterangaben entstehen', () => {
  assert.equal(providerHtml(page, {}), page);
  assert.throws(() => providerHtml(page, { SITE_PUBLISH: 'true' }), /Impressum/);
  assert.throws(() => providerHtml(page, { ...provider, SITE_ADDRESS: '  ' }), /Impressum/);
  assert.throws(
    () => providerHtml(page, { ...provider, SITE_EMAIL: 'keine Adresse' }),
    /SITE_EMAIL/,
  );
});

test('Die Seite enthält eine einzige, maskierte Anschrift und einen E-Mail-Link', () => {
  const html = providerHtml(page, provider);
  assert.doesNotMatch(html, /Vorschau/);
  assert.match(html, /Test &amp; Beispiel &lt;Kurs&gt;/);
  assert.equal(html.split(provider.SITE_ADDRESS).length, 2);
  assert.ok(html.includes('href="mailto:kurs@example.org"'));
  for (const id of ['impressum', 'datenschutz', 'quellen']) {
    assert.ok(html.includes('id="' + id + '"'));
  }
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
