import Link from "next/link";
import {
  ArrowRight,
  Building,
  Camera,
  CheckCircle2,
  Link2,
  MapPin,
  Sofa,
  TrendingUp,
} from "lucide-react";
import { BAKU_DISTRICTS, REGION_CITIES } from "@/lib/valuation/geography";
import { formatAzn } from "@/lib/valuation/format";

export default function HomePage() {
  const featuredDistricts = BAKU_DISTRICTS.slice(0, 6);
  const featuredRegions = REGION_CITIES.slice(0, 6);

  return (
    <div>
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                <MapPin className="h-3.5 w-3.5" />
                Bakı (12 rayon, 32 zona) və 15 Region üzrə AZN bazarı
              </div>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Azərbaycan daşınmaz əmlak bazarı üçün{" "}
                <span className="text-emerald-400">dəqiq və şəffaf</span>{" "}
                qiymətləndirmə
              </h1>
              <p className="sr-only">
                Azərbaycan daşınmaz əmlak bazarı üçün dəqiq və şəffaf qiymətləndirmə
              </p>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                MülkDəyər lokasiya göstəricilərini, interyer fotolarındakı təmir
                səviyyəsini, mebel və məişət avadanlıqlarının amortizasiyasını və
                oxşar elanları təhlil edərək AZN (₼) ilə şəffaf qiymət hesabatı təqdim edir.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/qiymetlendirme/manual"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/40 transition-colors hover:bg-emerald-400"
                >
                  Əl ilə qiymətləndir
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/qiymetlendirme/elan-url"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/70 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:border-slate-500 hover:bg-slate-800"
                >
                  <Link2 className="h-4 w-4 text-emerald-400" />
                  Elan linkini yoxla
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Çıxarış / Müqavilə / Bələdiyyə əmsalları
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Əşyalı və əşyasız ayrı hesablanma
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Standart və MİDA ipoteka analizi
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-emerald-300">
                      Nümunə Bazar Hesabatı
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-white">
                      Xətai r., Ağ Şəhər — Yeni tikili
                    </h2>
                  </div>
                  <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    Etibarlılıq: 91%
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-slate-900/80 p-3.5">
                    <p className="text-xs text-slate-400">Orta Bazar Dəyəri</p>
                    <p className="mt-1 text-xl font-extrabold text-white">396{"\u00A0"}000 ₼</p>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 p-3.5">
                    <p className="text-xs text-slate-400">1 m² Qiyməti</p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-400">3{"\u00A0"}600 ₼/m²</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 text-xs text-slate-300">
                  <div className="flex items-center justify-between rounded-lg bg-slate-900/50 px-3 py-2">
                    <span>Əmlak (əşyasız, 110 m², Çıxarış)</span>
                    <span className="font-semibold text-white">376{"\u00A0"}000 ₼</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-900/50 px-3 py-2">
                    <span>Mebel və texnika dəyəri</span>
                    <span className="font-semibold text-emerald-300">+20{"\u00A0"}000 ₼</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-900/50 px-3 py-2">
                    <span>Təxmini aylıq kirayə gəliri</span>
                    <span className="font-semibold text-white">1{"\u00A0"}300 ₼/ay</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Hər bir amili nəzərə alan şəffaf qiymətləndirmə
          </h2>
          <p className="mt-3 text-slate-600">
            Sadəcə rayon ortalaması deyil — əmlakın layihə tipi, sənəd statusu, foto
            analizi və əşya vəziyyəti üzrə tam amil bölgüsü.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Building className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">
              Bakı və 15 Region Bazası
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Bakının 12 rayonu, 32 metro/mikrorayon zonası (Ağ Şəhər, İçərişəhər,
              Masazır daxil) və Gəncə, Sumqayıt, Qəbələ kimi 15 region şəhəri üzrə real
              AZN/m² indeksləri.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Camera className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">
              İnteryer Foto və Əşya Təhlili
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Yüklənən fotolar əsasında təmir səviyyəsinin qiymətləndirilməsi,
              əlavə olaraq mebel və məişət texnikası dəyərinin amortizasiya ilə
              ayrıca hesablanması.
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <Sofa className="h-4 w-4" />
              Əşyalı / Əşyasız şəffaf bölgü
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <TrendingUp className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">
              Oxşar Elanlar və İpoteka Analizi
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Elan linki üzrə oxşar əmlaklarla müqayisə, elanın bazar qiymətindən
              baha və ya ucuz olmasının müəyyənləşdirilməsi, Standart və MİDA ipoteka
              ödəniş kalkulyatoru.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Bakı rayonları üzrə orta 1 m² göstəriciləri
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Yeni və köhnə tikililər üzrə ilkin bazar orientirləri (AZN / m²)
              </p>
            </div>
            <Link
              href="/qiymetlendirme/manual"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Öz əmlakınızı hesablayın
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredDistricts.map((d) => (
              <div
                key={d.slug}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-emerald-300"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">{d.nameAz} rayonu</h3>
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                    +{d.annualTrendPct}% illik
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Yeni tikili</p>
                    <p className="font-bold text-slate-900">
                      {formatAzn(d.yeniTikiliSqm)}/m²
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Köhnə tikili</p>
                    <p className="font-bold text-slate-900">
                      {formatAzn(d.kohneTikiliSqm)}/m²
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div>
                <h3 className="text-xl font-bold">Region şəhərləri üzrə əhatə</h3>
                <p className="mt-1 text-sm text-slate-300">
                  {featuredRegions.map((r) => `${r.nameAz} (${formatAzn(r.yeniTikiliSqm)}/m²)`).join(" • ")} və daha 9 region
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/paketler"
                  className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Paketlərə bax
                </Link>
                <Link
                  href="/qeydiyyat"
                  className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Pulsuz hesab aç (5 kredit)
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
