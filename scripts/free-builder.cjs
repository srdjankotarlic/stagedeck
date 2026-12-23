// Free is an independent, installable edition. The default build stays full.
// Changes to an editable preference or a URL never determine the edition.
const { build } = require('../package.json');
module.exports = {
  ...build,
  appId: 'com.stagedeck.trial',
  productName: 'StageDeck Trial',
  extraMetadata: { stagedeckFree: true, productName: 'StageDeck Trial' },
  directories: { output: 'release/free' },
  extraResources: [
    { from: 'LICENSE', to: 'StageDeck-LICENSE.txt' },
    { from: 'dist/free/plugin', to: 'plugin' },
    { from: 'dist/free', to: 'installers', filter: ['*.streamDeckPlugin', '*.streamDeckProfile'] },
    { from: 'scripts/free-start.txt', to: 'Start Here.txt' }
  ],
  win: { ...build.win, artifactName: 'StageDeck-Trial-Windows-x64.${ext}' },
  mac: { ...build.mac, artifactName: 'StageDeck-Trial-Mac-universal.${ext}' },
  nsis: { ...build.nsis, shortcutName: 'StageDeck Trial' }
};
