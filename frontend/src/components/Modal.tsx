import { useEffect, useRef, type ReactNode } from 'react';

export function Modal({
  label,
  close,
  busy = false,
  hasReturn = false,
  children,
}: {
  label: string;
  close: () => void;
  busy?: boolean;
  hasReturn?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => {
      dialog.close?.();
      if (
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        !trigger.matches(':disabled')
      )
        trigger.focus();
      else document.querySelector<HTMLElement>('main h1')?.focus();
    };
  }, []);
  useEffect(() => {
    const dialog = ref.current!;
    if (!busy && !dialog.contains(document.activeElement))
      dialog.querySelector<HTMLButtonElement>('button:enabled')?.focus();
  });
  return (
    <dialog
      ref={ref}
      aria-label={label}
      aria-modal="true"
      aria-busy={busy}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        const controls = e.currentTarget.querySelectorAll<HTMLElement>(
          'button:enabled,input:enabled',
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (!first || e.target === (e.shiftKey ? first : last)) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="dialog-top">
        <span className="meta">{label}</span>
        {!hasReturn && (
          <button disabled={busy} onClick={close} aria-label="Close">
            ×
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
