import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <h2 className="text-base font-bold text-white">MülkDəyər</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Bakı şəhərinin 12 rayonu, 32 mikrorayon/metro zonası və Azərbaycanın 15
              bölgəsi üzrə AZN (₼) bazar qiymətləndirmə platforması.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Platforma bölmələri</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link href="/qiymetlendirme/manual" className="hover:text-emerald-400">
                  Əl ilə qiymətləndirmə
                </Link>
              </li>
              <li>
                <Link href="/qiymetlendirme/elan-url" className="hover:text-emerald-400">
                  Elan linki ilə təhlil
                </Link>
              </li>
              <li>
                <Link href="/paketler" className="hover:text-emerald-400">
                  Paketlər və tariflər
                </Link>
              </li>
              <li>
                <Link href="/hesabim" className="hover:text-emerald-400">
                  Şəxsi kabinet
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Analitik qeyd</h3>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              MülkDəyər tərəfindən təqdim edilən qiymət intervalları bazar göstəriciləri,
              interyer təmir analizi, əşya dəyəri və müqayisəli elanlar əsasında
              hesablanır. Rəsmi notarial və ya bank girov ekspertizası əvəzedicisi deyil.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} MülkDəyər (mulkdeyer.az). Bütün hüquqlar qorunur.</p>
          <p>Valyuta: Azərbaycan Manatı (AZN / ₼)</p>
        </div>
      </div>
    </footer>
  );
}
