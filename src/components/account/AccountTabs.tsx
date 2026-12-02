"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/hesabim", label: "Qiymətləndirmələrim", exact: true },
  { href: "/hesabim/secilmisler", label: "Seçilmişlər", exact: false },
  { href: "/hesabim/balans", label: "Balans və paket", exact: false },
  { href: "/hesabim/profil", label: "Profil", exact: false },
];

export function AccountTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hesab bölmələri" className="print:hidden -mb-px flex gap-1 overflow-x-auto border-b border-slate-200">
      {TABS.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
