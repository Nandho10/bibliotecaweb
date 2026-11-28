import { useEffect, useRef, useState, type ReactNode } from "react";

interface DropdownMenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  widthClass?: string;
}

function getDropdownCloseDuration(): number {
  const val = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--dropdown-close-dur")
  );
  return Number.isFinite(val) ? val : 150;
}

export function DropdownMenu({
  trigger,
  children,
  align = "right",
  widthClass = "w-64",
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  const closeMenu = () => {
    if (!open) return;
    setOpen(false);
    setClosing(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setClosing(false), getDropdownCloseDuration());
  };

  const toggleMenu = () => {
    if (open) {
      closeMenu();
    } else {
      if (timerRef.current) clearTimeout(timerRef.current);
      setClosing(false);
      setOpen(true);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const origin = align === "right" ? "top-right" : "top-left";
  const posClass = align === "right" ? "right-0" : "left-0";
  const stateClass = open ? "is-open" : closing ? "is-closing" : "";

  return (
    <div ref={wrapRef} className="relative inline-block">
      {trigger({ open, toggle: toggleMenu })}
      <div
        data-origin={origin}
        className={`t-dropdown ${stateClass} absolute ${posClass} top-full z-40 mt-2 ${widthClass} rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-xl`}
      >
        {children(closeMenu)}
      </div>
    </div>
  );
}
