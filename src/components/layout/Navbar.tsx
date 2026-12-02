"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, Menu, ShieldCheck, X } from "lucide-react";
import { LogoutButton } from "@/components/auth/LogoutButton";

export interface NavbarUser {
  fullName: string;
  role: "USER" | "ADMIN";
  credits: number;
}

interface NavbarProps {
  user: NavbarUser | null;
}

export function Navbar({ user }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-slate-900 transition-opacity hover:opacity-90"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
            <Building2 className="h-5 w-5" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-lg font-bold tracking-tight text-slate-900">
              MülkDəyər
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              Əmlak Qiymətləndirmə
            </span>
          </span>
        </Link>

        <nav
          aria-label="Əsas naviqasiya"
          className="hidden items-center gap-6 text-sm font-medium text-slate-700 lg:flex"
        >
          <Link
            href="/qiymetlendirme/manual"
            className="transition-colors hover:text-emerald-700"
          >
            Əl ilə qiymətləndirmə
          </Link>
          <Link
            href="/qiymetlendirme/elan-url"
            className="transition-colors hover:text-emerald-700"
          >
            Elan linki ilə təhlil
          </Link>
          <Link
            href="/paketler"
            className="transition-colors hover:text-emerald-700"
          >
            Paketlər
          </Link>
          <Link
            href="/hesabim"
            className="transition-colors hover:text-emerald-700"
          >
            Hesabım
          </Link>
          {user?.role === "ADMIN" ? (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              İdarəetmə paneli
            </Link>
          ) : null}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                {user.role === "ADMIN" ? "Limitsiz (Admin)" : `${user.credits} kredit`}
              </span>
              <Link
                href="/hesabim"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100"
              >
                {user.fullName}
              </Link>
              <LogoutButton />
            </div>
          ) : (
            <>
              <Link
                href="/giris"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Daxil ol
              </Link>
              <Link
                href="/qeydiyyat"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
              >
                Qeydiyyat
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Menyunu aç və ya bağla"
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link
              href="/qiymetlendirme/manual"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-1.5 hover:bg-slate-50"
            >
              Əl ilə qiymətləndirmə
            </Link>
            <Link
              href="/qiymetlendirme/elan-url"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-1.5 hover:bg-slate-50"
            >
              Elan linki ilə təhlil
            </Link>
            <Link
              href="/paketler"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-1.5 hover:bg-slate-50"
            >
              Paketlər
            </Link>
            <Link
              href="/hesabim"
              onClick={() => setMobileOpen(false)}
              className="rounded-md px-2 py-1.5 hover:bg-slate-50"
            >
              Hesabım
            </Link>
            {user?.role === "ADMIN" ? (
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className="rounded-md bg-slate-900 px-3 py-2 text-white"
              >
                İdarəetmə paneli
              </Link>
            ) : null}
            <div className="mt-2 flex items-center gap-3 border-t border-slate-100 pt-3">
              {user ? (
                <div className="flex w-full flex-col gap-2">
                  <Link
                    href="/hesabim"
                    onClick={() => setMobileOpen(false)}
                    className="w-full rounded-lg bg-emerald-50 px-3 py-2 text-center font-semibold text-emerald-800"
                  >
                    {user.fullName} (
                    {user.role === "ADMIN"
                      ? "Limitsiz"
                      : `${user.credits} kredit`}
                    )
                  </Link>
                  <LogoutButton
                    onDone={() => setMobileOpen(false)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-center font-medium text-slate-700"
                  />
                </div>
              ) : (
                <>
                  <Link
                    href="/giris"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center font-medium text-slate-700"
                  >
                    Daxil ol
                  </Link>
                  <Link
                    href="/qeydiyyat"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-center font-semibold text-white"
                  >
                    Qeydiyyat
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
