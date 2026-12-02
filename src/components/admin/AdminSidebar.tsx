"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building,
  CreditCard,
  FileSearch,
  LayoutDashboard,
  Users,
} from "lucide-react";

const LINKS = [
  { href: "/admin", label: "İcmal", icon: LayoutDashboard, exact: true },
  { href: "/admin/bazar-qiymetleri", label: "Bazar qiymətləri", icon: BarChart3, exact: false },
  { href: "/admin/muqayiseli-elanlar", label: "Müqayisəli elanlar", icon: Building, exact: false },
  { href: "/admin/istifadeciler", label: "İstifadəçilər", icon: Users, exact: false },
  { href: "/admin/monetizasiya", label: "Monetizasiya", icon: CreditCard, exact: false },
  { href: "/admin/audit-jurnali", label: "Audit jurnalı", icon: FileSearch, exact: false },
  { href: "/admin/sistem", label: "Sistem", icon: Activity, exact: false },
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 lg:w-64">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          İdarəetmə paneli
        </p>
        <nav aria-label="Admin bölmələri" className="mt-1 space-y-1">
          {LINKS.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-emerald-400" : "text-slate-500"}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
