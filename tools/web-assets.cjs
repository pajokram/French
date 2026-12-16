const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const Papa = require('papaparse');

function licenseText(bundleLicenses) {
  // Angular extracts JavaScript notices during production builds, but skips CSS and fonts.
  const packages = ['@fontsource/inter', 'material-design-icons', 'tailwindcss'];
  if (!bundleLicenses) {
    packages.push(
      '@angular/core',
      '@angular/material',
      'papaparse',
      'rxjs',
      'zone.js',
      'jspdf',
      'jspdf-autotable',
    );
  }
  const texts = packages.map((name) => {
    const file = ['rxjs', 'jspdf-autotable'].includes(name) ? 'LICENSE.txt' : 'LICENSE';
    return (
      'Package: ' +
      name +
      '\n\n' +
      readFileSync(join(__dirname, '../node_modules', name, file), 'utf8')
    );
  });
  const preview =
    'Entwicklungsvorschau · Die vollständige Liste wird beim Produktionsbuild erzeugt.';
  return [bundleLicenses || preview, ...texts].join('\n\n' + '-'.repeat(80) + '\n');
}

function providerHtml(template, env) {
  const name = env.SITE_NAME?.trim();
  const address = env.SITE_ADDRESS?.trim();
  // Keep the public email in the static page, including during local development.
  if (!name || !address) return template;
  const marker = '<!-- Anbieter -->';
  if (!template.includes(marker)) throw new Error('Anbieterfeld fehlt in rechtliches.html.');
  const escape = (text) =>
    text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return template.replace(marker, () => escape(name) + '\n' + escape(address) + '\n');
}

function approvedAudio(dataDir) {
  function rows(file) {
    const csv = readFileSync(join(dataDir, file), 'utf8');
    const { data, errors } = Papa.parse(csv, {
      delimiter: ';',
      header: true,
      skipEmptyLines: true,
      transform: (value) => value.trim(),
    });
    if (errors.length) throw new Error(file + ': ' + errors[0].message);
    return data;
  }

  const files = new Set();
  const enabled = (value) => /^(true|1|y|yes)$/i.test(value);
  for (const word of rows('terms.csv')) {
    if (word.term_text && enabled(word.has_audio))
      files.add('term_' + word.lang + word.id + '.mp3');
  }
  for (const row of rows('sentences.csv')) {
    if (!row.fr || !row.de) continue;
    if (enabled(row.has_audio_fr)) files.add('fr' + row.id + '.mp3');
    if (enabled(row.has_audio_de)) files.add('de' + row.id + '.mp3');
  }
  return files;
}

module.exports = { approvedAudio, licenseText, providerHtml };
