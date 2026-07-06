const { fetchAiRouteWithTimeout } = require('./PersonalizationEngine');

describe('fetchAiRouteWithTimeout', () => {
  it('aborts slow AI route requests so the app can use fallback', async () => {
    const fetchImpl = jest.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      });
    }));

    await expect(fetchAiRouteWithTimeout(
      'https://example.com/api/generate-protocol',
      { ok: true },
      1,
      fetchImpl,
    )).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
