// Free is an independent, installable edition. The default build stays full.
// Changes to an editable preference or a URL never determine the edition.
const { build } = require('../package.json');
module.exports = {
  ...build,
  appId: 'com.stagedeck.free',
  productName: 'StageDeck Free',
  extraMetadata: { stagedeckFree: true, productName: 'StageDeck Free' },
  directories: { output: 'release/free' },
  extraResources: [
    { from: 'LICENSE', to: 'StageDeck-LICENSE.txt' },
    { from: 'dist/free/plugin', to: 'plugin' },
    { from: 'dist/free', to: 'installers', filter: ['*.streamDeckPlugin', '*.streamDeckProfile'] },
    { from: 'scripts/free-start.txt', to: 'Start Here.txt' }
  ],
  win: { ...build.win, artifactName: 'StageDeck-Free-Windows-x64.${ext}' },
  mac: { ...build.mac, artifactName: 'StageDeck-Free-Mac-universal.${ext}' },
  nsis: { ...build.nsis, shortcutName: 'StageDeck Free' }
};
