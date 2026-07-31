const getConfig = require('./app.config.js');

describe('app.config.js', () => {
  it('injects a non-empty gitCommitHash into extra', () => {
    const config = getConfig();
    expect(typeof config.extra.gitCommitHash).toBe('string');
    expect(config.extra.gitCommitHash.length).toBeGreaterThan(0);
  });

  it('preserves the base app.json expo fields (spot check)', () => {
    const config = getConfig();
    expect(config.slug).toBe('rise-by-solis');
    expect(config.ios.bundleIdentifier).toBe('com.solis.rise');
  });
});
