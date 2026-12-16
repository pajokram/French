const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync, readdirSync, unlinkSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseArgs } = require('node:util');
const { approvedAudio, licenseText, providerHtml } = require('./web-assets.cjs');

const args = process.argv.slice(2);
const { values } = parseArgs({
  args,
  options: {
    'output-path': { type: 'string' },
    configuration: { type: 'string', short: 'c', default: 'production' },
  },
  strict: false,
});
const output =
  values['output-path'] ||
  require('../angular.json').projects.FrenchCourse.architect.build.options.outputPath;
const browser = join(output, 'browser');
const configurations = values.configuration.split(',');

execFileSync(process.execPath, [require.resolve('@angular/cli/bin/ng.js'), 'build', ...args], {
  stdio: 'inherit',
});

// Browsers cache favicons across deployments. Only change the URL when the SVG changes.
const iconVersion = createHash('sha256')
  .update(readFileSync(join(browser, 'favicon.svg')))
  .digest('hex')
  .slice(0, 12);
// The standalone legal page shares Angular's Tailwind bundle, including its production hash.
const stylesheet = readdirSync(browser).find((name) => /^styles(?:-[\w-]+)?\.css$/.test(name));
if (!stylesheet) throw new Error('Tailwind-Bundle fehlt im Webbuild.');
for (const page of ['index.html', 'rechtliches.html']) {
  const file = join(browser, page);
  const template = readFileSync(file, 'utf8');
  let html = template;
  if (page === 'rechtliches.html') {
    html = providerHtml(template, process.env);
    if (html === template)
      console.warn(
        '::warning::Im Impressum fehlen Name und Anschrift. SITE_NAME und SITE_ADDRESS prüfen.',
      );
  }
  writeFileSync(
    file,
    html
      .replace('href="styles.css"', `href="${stylesheet}"`)
      .replace('href="favicon.svg"', `href="favicon.svg?v=${iconVersion}"`),
  );
}

const development = configurations.includes('development') && process.env.SITE_PUBLISH !== 'true';
const licenses = development
  ? undefined
  : readFileSync(join(output, '3rdpartylicenses.txt'), 'utf8');
writeFileSync(join(browser, '3rdpartylicenses.txt'), licenseText(licenses));

// A local editor build reads both data and recordings through the development server.
if (configurations.includes('local') && process.env.SITE_PUBLISH !== 'true') return;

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
