import type {
  DocumentType,
  MortgagePlanBreakdown,
  MortgageYieldSummary,
  RepairLevel,
} from "@/types/valuation";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function calculateMortgageOption(params: {
  program: "standart" | "mida";
  labelAz: string;
  propertyPriceAzn: number;
  annualRatePct: number;
  downPaymentPct: number;
  termYears: number;
  eligible: boolean;
  ineligibilityReasonAz: string | null;
}): MortgagePlanBreakdown {
  const safePrice = Number.isFinite(params.propertyPriceAzn)
    ? Math.max(0, Math.round(params.propertyPriceAzn))
    : 0;
  const safeDownPct = clamp(
    Number.isFinite(params.downPaymentPct) ? params.downPaymentPct : 20,
    0,
    95,
  );
  const safeRatePct = clamp(
    Number.isFinite(params.annualRatePct) ? params.annualRatePct : 8,
    0,
    35,
  );
  const safeTermYears = clamp(
    Number.isFinite(params.termYears) ? Math.round(params.termYears) : 25,
    1,
    35,
  );

  const downPaymentAzn = Math.round(safePrice * (safeDownPct / 100));
  const loanAmountAzn = Math.max(0, safePrice - downPaymentAzn);
  const months = Math.max(1, safeTermYears * 12);
  const monthlyRate = safeRatePct / 100 / 12;

  let monthlyPaymentAzn = 0;
  if (loanAmountAzn > 0) {
    if (monthlyRate === 0) {
      monthlyPaymentAzn = Math.round(loanAmountAzn / months);
    } else {
      const factor = Math.pow(1 + monthlyRate, months);
      monthlyPaymentAzn = Math.round(
        (loanAmountAzn * monthlyRate * factor) / (factor - 1),
      );
    }
  }

  const totalPaymentAzn = monthlyPaymentAzn * months;
  const totalInterestAzn = Math.max(0, totalPaymentAzn - loanAmountAzn);

  return {
    program: params.program,
    labelAz: params.labelAz,
    eligible: params.eligible,
    ineligibilityReasonAz: params.ineligibilityReasonAz,
    propertyPriceAzn: safePrice,
    downPaymentPct: safeDownPct,
    downPaymentAzn,
    loanAmountAzn,
    annualRatePct: safeRatePct,
    termYears: safeTermYears,
    monthlyPaymentAzn,
    totalPaymentAzn,
    totalInterestAzn,
  };
}

export function calculateCustomMortgage(params: {
  propertyPriceAzn: number;
  annualRatePct: number;
  downPaymentPct: number;
  termYears: number;
}): {
  downPaymentAzn: number;
  loanAmountAzn: number;
  monthlyPaymentAzn: number;
  totalPaymentAzn: number;
  totalInterestAzn: number;
} {
  const safeRate = clamp(
    Number.isFinite(params.annualRatePct) ? params.annualRatePct : 8,
    0,
    30,
  );
  const safeDown = clamp(
    Number.isFinite(params.downPaymentPct) ? params.downPaymentPct : 20,
    5,
    90,
  );
  const safeYears = clamp(
    Number.isFinite(params.termYears) ? Math.round(params.termYears) : 25,
    1,
    35,
  );

  const res = calculateMortgageOption({
    program: "standart",
    labelAz: "Fərdi İpoteka Hesablaması",
    propertyPriceAzn: params.propertyPriceAzn,
    annualRatePct: safeRate,
    downPaymentPct: safeDown,
    termYears: safeYears,
    eligible: true,
    ineligibilityReasonAz: null,
  });

  return {
    downPaymentAzn: res.downPaymentAzn,
    loanAmountAzn: res.loanAmountAzn,
    monthlyPaymentAzn: res.monthlyPaymentAzn,
    totalPaymentAzn: res.totalPaymentAzn,
    totalInterestAzn: res.totalInterestAzn,
  };
}

const REPAIR_YIELD_DELTA: Record<RepairLevel, number> = {
  temirsiz: -1.1,
  orta: 0,
  yaxsi: 0.25,
  ela_dizayner: 0.45,
};

export function evaluateMortgageAndYield(params: {
  estimatedPriceAzn: number;
  documentType: DocumentType;
  repairLevel: RepairLevel;
  isFurnished: boolean;
  furnitureValueAzn: number;
  baseRentalYieldAnnualPct: number;
}): MortgageYieldSummary {
  const safePrice = Math.max(500, Math.round(params.estimatedPriceAzn));
  const isMortgageEligible = params.documentType === "cixaris";
  const ineligibilityReasonAz = isMortgageEligible
    ? null
    : "İpoteka kreditləşməsi üçün Çıxarış (Kupça) tələb olunur";

  const standart = calculateMortgageOption({
    program: "standart",
    labelAz: "Standart Bank İpotekası",
    propertyPriceAzn: safePrice,
    annualRatePct: 8,
    downPaymentPct: 20,
    termYears: 25,
    eligible: isMortgageEligible,
    ineligibilityReasonAz,
  });

  const mida = calculateMortgageOption({
    program: "mida",
    labelAz: "MİDA / Güzəştli İpoteka",
    propertyPriceAzn: safePrice,
    annualRatePct: 4,
    downPaymentPct: 10,
    termYears: 30,
    eligible: isMortgageEligible,
    ineligibilityReasonAz,
  });

  const baseYield = Number.isFinite(params.baseRentalYieldAnnualPct)
    ? params.baseRentalYieldAnnualPct
    : 5.5;
  const repairDelta = REPAIR_YIELD_DELTA[params.repairLevel] ?? 0;
  // Baza kirayə gəlirliliyi real bazar kirayələrinə uyğundur; əşyasız əmlak ~10-14% aşağı kirayələnir.
  const furnishedDelta = params.isFurnished
    ? params.furnitureValueAzn > 0
      ? 0.35
      : 0.15
    : -0.45;
  const luxuryTaper =
    safePrice > 600_000 ? 0.85 : safePrice > 380_000 ? 0.92 : 1.0;
  const targetGrossYieldPct = clamp(
    (baseYield + repairDelta + furnishedDelta) * luxuryTaper,
    3.0,
    10.0,
  );

  const estimatedMonthlyRentAzn = Math.max(
    50,
    Math.round(((safePrice * (targetGrossYieldPct / 100)) / 12) / 10) * 10,
  );
  const estimatedAnnualRentAzn = estimatedMonthlyRentAzn * 12;
  const grossRentalYieldPct = Number(
    ((estimatedAnnualRentAzn / safePrice) * 100).toFixed(2),
  );
  const annualNetRentAzn = Math.round(estimatedAnnualRentAzn * 0.88);
  const netRentalYieldPct = Number(
    ((annualNetRentAzn / safePrice) * 100).toFixed(2),
  );
  const paybackYears = Number((safePrice / estimatedAnnualRentAzn).toFixed(1));
  const netPaybackYears = Number((safePrice / Math.max(1, annualNetRentAzn)).toFixed(1));

  return {
    standart,
    mida,
    isMortgageEligible,
    ineligibilityReasonAz,
    estimatedMonthlyRentAzn,
    monthlyRentAzn: estimatedMonthlyRentAzn,
    estimatedAnnualRentAzn,
    annualNetRentAzn,
    grossRentalYieldPct,
    annualYieldPct: grossRentalYieldPct,
    netRentalYieldPct,
    paybackYears,
    netPaybackYears,
  };
}
