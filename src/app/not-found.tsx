import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-20 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
        <SearchX className="h-8 w-8" />
      </span>
      <p className="mt-5 text-xs font-bold uppercase tracking-widest text-emerald-700">
        404 Xətası
      </p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
        Səhifə tapılmadı (404)
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
        Axtardığınız səhifə və ya qiymətləndirmə hesabatı mövcud deyil, silinib və ya paylaşım linki ləğv edilib.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Ana səhifəyə qayıt
        </Link>
        <Link
          href="/qiymetlendirme/manual"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          Yeni qiymətləndirmə
        </Link>
      </div>
    </div>
  );
}
