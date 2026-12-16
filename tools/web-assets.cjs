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
  const email = env.SITE_EMAIL?.trim();
  if (!name || !address || !email) {
    if (env.SITE_PUBLISH === 'true' || name || address || email) {
      throw new Error('Impressum unvollständig. SITE_NAME, SITE_ADDRESS und SITE_EMAIL angeben.');
    }
    return template;
  }
  if (!/^[^\s<>"?&@]+@[^\s<>"?&@]+\.[^\s<>"?&@]+$/.test(email)) {
    throw new Error('SITE_EMAIL muss eine einzelne E-Mail-Adresse sein.');
  }
  const escape = (text) =>
    text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const contact = [
    escape(name),
    escape(address),
    '<a href="mailto:' + email + '">' + email + '</a>',
  ];
  const marker = /<address id="anbieter">[^<]*<\/address>/;
  if (!marker.test(template)) throw new Error('Anbieterfeld fehlt in rechtliches.html.');
  return template.replace(
    marker,
    () => '<address id="anbieter">' + contact.join('\n') + '</address>',
  );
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
