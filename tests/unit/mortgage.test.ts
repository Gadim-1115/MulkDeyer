import { describe, expect, it } from "vitest";
import {
  calculateCustomMortgage,
  calculateMortgageOption,
  evaluateMortgageAndYield,
} from "@/lib/valuation/mortgage";

describe("Mortgage (Standart vs MİDA) & Rental Yield Estimator (F7)", () => {
  it("computes accurate Standart (8%/20%/25y) and MİDA (4%/10%/30y) annuities", () => {
    const summary = evaluateMortgageAndYield({
      estimatedPriceAzn: 200_000,
      documentType: "cixaris",
      repairLevel: "yaxsi",
      isFurnished: true,
      furnitureValueAzn: 10_000,
      baseRentalYieldAnnualPct: 5.8,
    });

    expect(summary.isMortgageEligible).toBe(true);
    expect(summary.ineligibilityReasonAz).toBeNull();

    // Standart: 20% down = 40,000, loan = 160,000, 8% / 12 for 300 months -> ~1,235 AZN/mo
    expect(summary.standart.downPaymentAzn).toBe(40_000);
    expect(summary.standart.loanAmountAzn).toBe(160_000);
    expect(summary.standart.annualRatePct).toBe(8);
    expect(summary.standart.termYears).toBe(25);
    expect(Math.abs(summary.standart.monthlyPaymentAzn - 1235)).toBeLessThanOrEqual(1);

    // MİDA: 10% down = 20,000, loan = 180,000, 4% / 12 for 360 months -> ~859 AZN/mo
    expect(summary.mida.downPaymentAzn).toBe(20_000);
    expect(summary.mida.loanAmountAzn).toBe(180_000);
    expect(summary.mida.annualRatePct).toBe(4);
    expect(summary.mida.termYears).toBe(30);
    expect(Math.abs(summary.mida.monthlyPaymentAzn - 859)).toBeLessThanOrEqual(1);
    expect(summary.mida.monthlyPaymentAzn).toBeLessThan(summary.standart.monthlyPaymentAzn);
  });

  it("marks mortgage ineligible for non-Çıxarış documents while still computing informational numbers", () => {
    for (const doc of ["muqavile", "belediyye", "senedsiz"] as const) {
      const summary = evaluateMortgageAndYield({
        estimatedPriceAzn: 150_000,
        documentType: doc,
        repairLevel: "orta",
        isFurnished: false,
        furnitureValueAzn: 0,
        baseRentalYieldAnnualPct: 5.5,
      });

      expect(summary.isMortgageEligible).toBe(false);
      expect(summary.standart.eligible).toBe(false);
      expect(summary.mida.eligible).toBe(false);
      expect(summary.ineligibilityReasonAz).toContain("Çıxarış");
      expect(summary.standart.monthlyPaymentAzn).toBeGreaterThan(0);
    }
  });

  it("handles custom mortgage overrides and 0% interest safely without NaN/Infinity", () => {
    const zeroRate = calculateMortgageOption({
      program: "standart",
      labelAz: "0% Test",
      propertyPriceAzn: 120_000,
      annualRatePct: 0,
      downPaymentPct: 25,
      termYears: 10,
      eligible: true,
      ineligibilityReasonAz: null,
    });
    // loan = 90,000 / 120 months = 750 AZN/mo
    expect(zeroRate.monthlyPaymentAzn).toBe(750);
    expect(zeroRate.totalInterestAzn).toBe(0);

    const custom = calculateCustomMortgage({
      propertyPriceAzn: 100_000,
      annualRatePct: 10,
      downPaymentPct: 50,
      termYears: 15,
    });
    expect(custom.downPaymentAzn).toBe(50_000);
    expect(custom.loanAmountAzn).toBe(50_000);
    expect(Number.isFinite(custom.monthlyPaymentAzn)).toBe(true);
    expect(custom.monthlyPaymentAzn).toBeGreaterThan(500);
  });

  it("produces finite rental yield and payback metrics across extreme Azerbaijan properties", () => {
    // Small regional flat (18 m² Bərdə ~ 14,000 AZN)
    const small = evaluateMortgageAndYield({
      estimatedPriceAzn: 14_000,
      documentType: "cixaris",
      repairLevel: "temirsiz",
      isFurnished: false,
      furnitureValueAzn: 0,
      baseRentalYieldAnnualPct: 6.0,
    });
    // Large luxury İçərişəhər property (450 m² ~ 2,000,000 AZN)
    const luxury = evaluateMortgageAndYield({
      estimatedPriceAzn: 2_000_000,
      documentType: "cixaris",
      repairLevel: "ela_dizayner",
      isFurnished: true,
      furnitureValueAzn: 50_000,
      baseRentalYieldAnnualPct: 5.0,
    });

    for (const s of [small, luxury]) {
      expect(Number.isFinite(s.estimatedMonthlyRentAzn)).toBe(true);
      expect(Number.isFinite(s.grossRentalYieldPct)).toBe(true);
      expect(Number.isFinite(s.netRentalYieldPct)).toBe(true);
      expect(Number.isFinite(s.paybackYears)).toBe(true);
      expect(s.estimatedMonthlyRentAzn).toBeGreaterThanOrEqual(50);
      expect(s.netRentalYieldPct).toBeLessThan(s.grossRentalYieldPct);
      expect(s.netPaybackYears).toBeGreaterThan(s.paybackYears);
    }
  });

  it("models realistic Azerbaijan monthly rents (unfurnished < furnished and luxury yield taper)", () => {
    const unfurnished = evaluateMortgageAndYield({
      estimatedPriceAzn: 220_000,
      documentType: "cixaris",
      repairLevel: "yaxsi",
      isFurnished: false,
      furnitureValueAzn: 0,
      baseRentalYieldAnnualPct: 5.6,
    });
    const furnished = evaluateMortgageAndYield({
      estimatedPriceAzn: 220_000,
      documentType: "cixaris",
      repairLevel: "yaxsi",
      isFurnished: true,
      furnitureValueAzn: 14_000,
      baseRentalYieldAnnualPct: 5.6,
    });

    expect(unfurnished.estimatedMonthlyRentAzn).toBeGreaterThanOrEqual(850);
    expect(unfurnished.estimatedMonthlyRentAzn).toBeLessThanOrEqual(1150);
    expect(furnished.estimatedMonthlyRentAzn).toBeGreaterThan(
      unfurnished.estimatedMonthlyRentAzn,
    );
    expect(furnished.estimatedMonthlyRentAzn).toBeLessThanOrEqual(1300);
  });
});
