/**
 * app.config.js
 *
 * Dynamic config wrapper around app.json. Its only job is to inject the
 * current git commit hash into `expo.extra` at config-evaluation time (expo
 * start / expo prebuild / eas build), so it can be read at runtime via
 * `Constants.expoConfig?.extra?.gitCommitHash` — see SettingsScreen's About
 * section. app.json remains the source of truth for everything else.
 */

const { execFileSync } = require('child_process');
const appJson = require('./app.json');

function getGitCommitHash() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: __dirname }).toString().trim();
  } catch {
    // No git available at build time (e.g. a source tarball) — don't fail the build over this.
    return 'unknown';
  }
}

module.exports = () => ({
  ...appJson.expo,
  extra: {
    ...appJson.expo.extra,
    gitCommitHash: getGitCommitHash(),
  },
});
