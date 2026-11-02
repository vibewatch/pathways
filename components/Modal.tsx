"use client";

import { useEffect, useRef } from "react";

export default function Modal({ title, onClose, className = "", children }: {
  title: string;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = ref.current;
    element?.querySelector<HTMLElement>("button, a[href], input")?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key !== "Tab") return;
      const focusable = Array.from(element?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input, select, [tabindex="0"]',
      ) || []).filter((item) => item.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    window.addEventListener("keydown", keydown);
    return () => { window.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [onClose, title]);

  return <>
    <div className="scrim" onClick={onClose} aria-hidden="true" />
    <div ref={ref} className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title}>
      <button className="text-button close" onClick={onClose}>Close <span aria-hidden="true">&times;</span></button>
      {children}
    </div>
  </>;
}
