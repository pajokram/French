const { execFileSync } = require('node:child_process');
const { readFileSync, readdirSync, unlinkSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseArgs } = require('node:util');
const { approvedAudio, licenseText, providerHtml } = require('./web-assets.cjs');

const args = process.argv.slice(2);
const { values } = parseArgs({
  args,
  options: { 'output-path': { type: 'string' } },
  strict: false,
});
const output =
  values['output-path'] ||
  require('../angular.json').projects.FrenchCourse.architect.build.options.outputPath;
const browser = join(output, 'browser');

execFileSync(process.execPath, [require.resolve('@angular/cli/bin/ng.js'), 'build', ...args], {
  stdio: 'inherit',
});

const legalPage = join(browser, 'rechtliches.html');
const template = readFileSync(legalPage, 'utf8');
const html = providerHtml(template, process.env);
if (html === template)
  console.warn(
    'Lokale Vorschau ohne Anbieterangaben. Vor der Veröffentlichung Impressum ergänzen.',
  );
writeFileSync(legalPage, html);

const licenses = readFileSync(join(output, '3rdpartylicenses.txt'), 'utf8');
writeFileSync(join(browser, '3rdpartylicenses.txt'), licenseText(licenses));

// Work only on Angular's generated copies. The editor keeps unapproved recordings for review.
const sounds = join(browser, 'sounds');
const approved = approvedAudio(join(browser, 'data'));
const copied = new Set(readdirSync(sounds));
const missing = [...approved].filter((file) => !copied.has(file));
if (missing.length)
  throw new Error('Freigegebene Audios fehlen: ' + missing.slice(0, 10).join(', '));
for (const file of copied) {
  if (file.endsWith('.mp3') && !approved.has(file)) unlinkSync(join(sounds, file));
}
console.log(approved.size + ' freigegebene Audiodateien im Webbuild.');
