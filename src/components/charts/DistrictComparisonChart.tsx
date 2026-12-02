"use client";

import { formatAzn } from "@/lib/valuation/format";
import {
  BAKU_DISTRICTS,
  NEIGHBORING_DISTRICTS,
  REGION_CITIES,
  type BakuDistrictSlug,
} from "@/lib/valuation/geography";
import type {
  ComparablesSummary,
  DistrictComparisonBar,
  PropertyType,
} from "@/types/valuation";

interface DistrictComparisonChartProps {
  subjectPricePerSqmAzn: number;
  subjectLabelAz: string;
  currentDistrictBenchmarkSqm: number;
  citySlug: string;
  districtSlug?: string | null;
  propertyType: PropertyType;
  comparablesSummary?: ComparablesSummary | null;
}

function getDistrictPropertyRate(
  source: {
    yeniTikiliSqm: number;
    kohneTikiliSqm: number;
    heyetEviSqm: number;
    bagEviSqm: number;
    ofisKommersiyaSqm: number;
  },
  propertyType: PropertyType,
): number {
  switch (propertyType) {
    case "yeni_tikili":
      return source.yeniTikiliSqm;
    case "kohne_tikili":
      return source.kohneTikiliSqm;
    case "heyet_evi":
      return source.heyetEviSqm;
    case "bag_evi":
      return source.bagEviSqm;
    case "ofis_kommersiya":
      return source.ofisKommersiyaSqm;
  }
}

function buildChartBars(props: DistrictComparisonChartProps): Array<{
  id: string;
  labelAz: string;
  pricePerSqmAzn: number;
  tone: "property" | "asking" | "median" | "district" | "neighbor";
}> {
  const bars: Array<{
    id: string;
    labelAz: string;
    pricePerSqmAzn: number;
    tone: "property" | "asking" | "median" | "district" | "neighbor";
  }> = [];

  const seenLabels = new Set<string>();
  const pushBar = (
    id: string,
    labelAz: string,
    pricePerSqmAzn: number,
    tone: "property" | "asking" | "median" | "district" | "neighbor",
  ) => {
    if (!Number.isFinite(pricePerSqmAzn) || pricePerSqmAzn <= 0) return;
    const key = labelAz.toLowerCase();
    if (seenLabels.has(key)) return;
    seenLabels.add(key);
    bars.push({
      id,
      labelAz,
      pricePerSqmAzn: Math.round(pricePerSqmAzn),
      tone,
    });
  };

  const serverBars: DistrictComparisonBar[] =
    props.comparablesSummary?.districtBenchmarks ?? [];

  pushBar("subject", "Sizin əmlak", props.subjectPricePerSqmAzn, "property");

  for (const sb of serverBars) {
    if (sb.key === "property") continue;
    const tone =
      sb.key === "asking"
        ? "asking"
        : sb.key === "comparables_median"
          ? "median"
          : sb.key === "micro" || sb.key === "district"
            ? "district"
            : "neighbor";
    pushBar(`srv-${sb.key}`, sb.labelAz, sb.pricePerSqmAzn, tone);
  }

  if (serverBars.length < 3) {
    if (
      props.comparablesSummary &&
      props.comparablesSummary.count > 0 &&
      props.comparablesSummary.medianPricePerSqmAzn > 0
    ) {
      pushBar(
        "comp-median",
        "Oxşar elanlar (median)",
        props.comparablesSummary.medianPricePerSqmAzn,
        "median",
      );
    }

    pushBar(
      "current-bench",
      `${props.subjectLabelAz} (baza)`,
      props.currentDistrictBenchmarkSqm,
      "district",
    );
  }

  // Add concrete neighboring Baku districts or peer regional cities for visual comparison
  if (props.citySlug === "baki" && props.districtSlug) {
    const neighborSlugs =
      NEIGHBORING_DISTRICTS[props.districtSlug as BakuDistrictSlug] ?? [];
    for (const nSlug of neighborSlugs.slice(0, 3)) {
      const def = BAKU_DISTRICTS.find((d) => d.slug === nSlug);
      if (def) {
        pushBar(
          `n-${def.slug}`,
          `${def.nameAz} r.`,
          getDistrictPropertyRate(def, props.propertyType),
          "neighbor",
        );
      }
    }
  } else if (props.citySlug !== "baki") {
    for (const r of REGION_CITIES.slice(0, 4)) {
      if (r.slug === props.citySlug) continue;
      pushBar(
        `r-${r.slug}`,
        r.nameAz,
        getDistrictPropertyRate(r, props.propertyType),
        "neighbor",
      );
      if (bars.length >= 7) break;
    }
  }

  return bars.slice(0, 7);
}

const TONE_FILL: Record<
  "property" | "asking" | "median" | "district" | "neighbor",
  string
> = {
  property: "#059669",
  asking: "#d97706",
  median: "#0284c7",
  district: "#334155",
  neighbor: "#64748b",
};

export function DistrictComparisonChart(props: DistrictComparisonChartProps) {
  const bars = buildChartBars(props);
  if (bars.length === 0) return null;

  const maxVal = Math.max(...bars.map((b) => b.pricePerSqmAzn), 100);
  const svgWidth = 680;
  const leftLabelWidth = 195;
  const rightValueWidth = 115;
  const plotWidth = svgWidth - leftLabelWidth - rightValueWidth;
  const rowHeight = 36;
  const topPad = 22;
  const bottomPad = 20;
  const svgHeight = Math.max(200, topPad + bars.length * rowHeight + bottomPad);

  return (
    <section className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Rayon və zona üzrə 1 m² müqayisə qrafiki
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Qiymətləndirilən əmlakın 1 m² dəyərinin bazar göstəriciləri və qonşu
            ərazilərlə müqayisəsi (₼/m²)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            Sizin əmlak
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-600" />
            Oxşar elanlar
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" />
            Ərazi indeksləri
          </span>
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          role="img"
          aria-label="Rayonlar üzrə 1 m² müqayisə qrafiki"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-auto w-full min-w-[500px]"
        >
          {/* Subtle vertical gridlines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const x = leftLabelWidth + plotWidth * ratio;
            return (
              <line
                key={ratio}
                x1={x}
                y1={topPad - 8}
                x2={x}
                y2={svgHeight - bottomPad}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          {bars.map((bar, index) => {
            const y = topPad + index * rowHeight;
            const barWidth = Math.max(
              8,
              Math.round((bar.pricePerSqmAzn / maxVal) * plotWidth),
            );
            const fill = TONE_FILL[bar.tone];

            return (
              <g key={bar.id}>
                <text
                  x={leftLabelWidth - 10}
                  y={y + 18}
                  textAnchor="end"
                  fill="#1e293b"
                  fontSize="12"
                  fontWeight={bar.tone === "property" ? "700" : "500"}
                >
                  {bar.labelAz.length > 26
                    ? `${bar.labelAz.slice(0, 24)}…`
                    : bar.labelAz}
                </text>

                <rect
                  x={leftLabelWidth}
                  y={y + 4}
                  width={plotWidth}
                  height={20}
                  rx={5}
                  fill="#f8fafc"
                />

                <rect
                  x={leftLabelWidth}
                  y={y + 4}
                  width={barWidth}
                  height={20}
                  rx={5}
                  fill={fill}
                />

                <text
                  x={leftLabelWidth + barWidth + 8}
                  y={y + 18}
                  textAnchor="start"
                  fill="#0f172a"
                  fontSize="12"
                  fontWeight="700"
                >
                  {`${formatAzn(bar.pricePerSqmAzn)}/m²`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
