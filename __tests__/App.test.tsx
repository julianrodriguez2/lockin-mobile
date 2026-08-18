import { createRuntime } from '../src/application/createRuntime';

describe('Phase 0 application foundation', () => {
  it('creates an in-memory runtime with a working clock', async () => {
    const runtime = createRuntime();

    expect(runtime.clock.now()).toBeInstanceOf(Date);
    await expect(runtime.restrictions.getStatus()).resolves.toBe('unavailable');
    await expect(runtime.notifications.getStatus()).resolves.toBe(
      'unavailable',
    );
  });
});
