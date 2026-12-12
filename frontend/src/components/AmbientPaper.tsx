import { useEffect, useRef } from 'react';
import './ambient.css';

export function AmbientPaper() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sheet = ref.current!;
    const media = window.matchMedia(
      '(min-width:960px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)',
    );
    let visible = false;
    let frame = 0;
    function move(event: PointerEvent) {
      if (frame || event.pointerType !== 'mouse') return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const x = (event.clientX / window.innerWidth - 0.5) * 28;
        const y = (event.clientY / window.innerHeight - 0.5) * 20;
        sheet.style.transform = 'translate(' + x + 'vw,' + y + 'vh)';
      });
    }
    function stop() {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
      frame = 0;
      sheet.style.removeProperty('transform');
    }
    function sync() {
      if (
        media.matches &&
        visible &&
        !document.hidden &&
        !document.querySelector('dialog[open]')
      ) {
        window.addEventListener('pointermove', move, { passive: true });
      } else stop();
    }
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    viewport.observe(sheet);
    const dialogs = new MutationObserver(sync);
    dialogs.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
      childList: true,
    });
    media.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      viewport.disconnect();
      dialogs.disconnect();
      media.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      stop();
    };
  }, []);
  return (
    <div className="ambient-paper" aria-hidden="true">
      <div ref={ref} />
    </div>
  );
}
