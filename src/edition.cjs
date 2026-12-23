// The regular MIT source build is the full edition. Official Free installers
// set the flag in the packaged metadata, separate from a user's library.
function edition(free, preview = false) {
  const name = free ? 'StageDeck Trial' : preview ? 'StageDeck Pro Preview' : 'StageDeck';
  const plugin = free ? 'com.stagedeck.free.presentations' : 'com.stagedeck.presentations';
  return Object.freeze({
    name, free, limit: free ? 1 : 32,
    bridgePort: free ? 49367 : preview ? 49365 : 49361,
    stagePort: free ? 49440 : preview ? 49420 : 49400,
    plugin, profile: free ? 'StageDeck Free XL.streamDeckProfile' : 'StageDeck XL.streamDeckProfile'
  });
}
module.exports = { edition };
