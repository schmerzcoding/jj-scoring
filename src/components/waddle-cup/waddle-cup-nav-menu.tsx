"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export function WaddleCupNavMenu({
  formatHref,
  rankingHref,
  className,
}: {
  formatHref: string;
  rankingHref: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={className}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        The Waddle Cup
        <span className="ml-1 text-[0.7em] opacity-80" aria-hidden="true">
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="nav-mobile-dropdown absolute left-0 z-50 mt-2 min-w-[12rem] overflow-hidden rounded-xl border border-border bg-surface-overlay py-1 shadow-xl shadow-black/40"
        >
          <Link
            href={formatHref}
            role="menuitem"
            className="block px-4 py-2.5 text-sm text-foreground hover:bg-surface-hover"
          >
            Format
          </Link>
          <Link
            href={rankingHref}
            role="menuitem"
            className="block px-4 py-2.5 text-sm text-foreground hover:bg-surface-hover"
          >
            2026 Ranking
          </Link>
        </div>
      )}
    </div>
  );
}
