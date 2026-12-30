import { useId, type ReactNode } from 'react';

/** Stays focusable when it isn't allowed, so the reason can be found by keyboard and screen reader too. */
export function ActionButton({ reason, onClick, main, children }: { reason: string | null; onClick: () => void; main?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <div className="action">
      <button className={main ? 'primary' : 'secondary'} aria-disabled={!!reason} aria-describedby={reason ? id : undefined} onClick={() => { if (!reason) onClick(); }}>{children}</button>
      {reason && <p className="reason" id={id}>{reason}</p>}
    </div>
  );
}
