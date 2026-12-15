module.exports = (config) => {
  config.set({
    basePath: '..',
    frameworks: ['jasmine'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
    ],
    reporters: ['progress', 'kjhtml'],
    browsers: ['Chrome'],
    restartOnFileChange: true,
    // Styles resolve fonts relative to Karma's /base/ URL. Angular serves them at /media/.
    proxies: { '/base/media/': '/media/' },
    // Allow slower headless browsers to finish rendering the first Angular fixtures.
    pingTimeout: 120000,
    browserNoActivityTimeout: 150000,
  });
};
