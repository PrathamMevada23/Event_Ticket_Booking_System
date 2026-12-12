import { fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AmbientPaper } from '../../src/components/AmbientPaper';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('the ink wash only queues one frame while visible and releases pending work', () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal('matchMedia', () => media);
  const disconnect = vi.fn();
  let visibility!: (entries: { isIntersecting: boolean }[]) => void;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(change: typeof visibility) {
        visibility = change;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const queue = vi.fn().mockReturnValue(42);
  const cancel = vi.fn();
  vi.stubGlobal('requestAnimationFrame', queue);
  vi.stubGlobal('cancelAnimationFrame', cancel);
  const { unmount } = render(<AmbientPaper />);
  const move = () =>
    fireEvent.pointerMove(window, {
      pointerType: 'mouse',
      clientX: 50,
      clientY: 20,
    });
  move();
  expect(queue).not.toHaveBeenCalled();
  visibility([{ isIntersecting: true }]);
  move();
  move();
  expect(queue).toHaveBeenCalledTimes(1);
  visibility([{ isIntersecting: false }]);
  expect(cancel).toHaveBeenCalledWith(42);
  move();
  expect(queue).toHaveBeenCalledTimes(1);
  visibility([{ isIntersecting: true }]);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  move();
  expect(queue).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
  document.dispatchEvent(new Event('visibilitychange'));
  move();
  expect(queue).toHaveBeenCalledTimes(2);
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(cancel).toHaveBeenLastCalledWith(42);
  move();
  expect(queue).toHaveBeenCalledTimes(2);
});
