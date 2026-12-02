import type { Locator, Page } from "@playwright/test";

export function parseAzn(text: string): number {
  const normalized = text.replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim();
  const match = normalized.match(/(-?\d[\d\s.,]*)/);
  if (!match) {
    throw new Error(`Could not parse AZN amount from text: "${text}"`);
  }
  const compact = match[1].replace(/\s+/g, "").replace(/[.,]+$/, "");
  // Strip comma thousands separators (e.g. "268,500" or "1,250.50") before treating remaining comma as decimal
  const digits = compact
    .replace(/,(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".");
  const num = Number(digits);
  if (!Number.isFinite(num)) {
    throw new Error(`Parsed non-finite AZN amount from text: "${text}"`);
  }
  return num;
}

export async function selectOptionResilient(
  control: Locator,
  valueOrLabel: string | RegExp,
): Promise<void> {
  const tagName = await control.evaluate((el) => el.tagName.toLowerCase());
  if (tagName === "select") {
    const opts = await control.locator("option").evaluateAll((els) =>
      els.map((el) => ({
        value: (el as HTMLOptionElement).value,
        label: (el.textContent ?? "").trim(),
      })),
    );

    if (typeof valueOrLabel === "string") {
      const target = valueOrLabel.trim();
      const byValue = opts.find((o) => o.value === target);
      if (byValue) {
        await control.selectOption(
          byValue.value ? { value: byValue.value } : { label: byValue.label },
        );
        return;
      }
      const byExactLabel = opts.find((o) => o.label === target);
      if (byExactLabel) {
        await control.selectOption(
          byExactLabel.value
            ? { value: byExactLabel.value }
            : { label: byExactLabel.label },
        );
        return;
      }
      const byInsensitiveLabel = opts.find(
        (o) => o.label.toLowerCase() === target.toLowerCase(),
      );
      if (byInsensitiveLabel) {
        await control.selectOption(
          byInsensitiveLabel.value
            ? { value: byInsensitiveLabel.value }
            : { label: byInsensitiveLabel.label },
        );
        return;
      }
      try {
        await control.selectOption({ value: valueOrLabel }, { timeout: 2000 });
        return;
      } catch {
        await control.selectOption({ label: valueOrLabel }, { timeout: 5000 });
        return;
      }
    }

    const byRegex = opts.find(
      (o) => valueOrLabel.test(o.label) || valueOrLabel.test(o.value),
    );
    if (byRegex) {
      await control.selectOption(
        byRegex.value ? { value: byRegex.value } : { label: byRegex.label },
      );
      return;
    }
    throw new Error(`No matching <option> found for ${String(valueOrLabel)}`);
  }

  // Fallback for custom ARIA combobox/listbox
  await control.click();
  const optionLocator = control
    .page()
    .getByRole("option", { name: valueOrLabel })
    .first();
  await optionLocator.click();
}

export const navLocators = {
  home: (page: Page) =>
    page.getByRole("link", { name: /ana səhifə|mülkdəyər/i }).first(),
  urlValuation: (page: Page) =>
    page.getByRole("link", { name: /elan linki/i }).first(),
  manualValuation: (page: Page) =>
    page.getByRole("link", { name: /əl ilə/i }).first(),
  plans: (page: Page) =>
    page.getByRole("link", { name: /paketlər/i }).first(),
  login: (page: Page) =>
    page.getByRole("link", { name: /daxil ol/i }).first(),
  register: (page: Page) =>
    page.getByRole("link", { name: /qeydiyyat/i }).first(),
  account: (page: Page) =>
    page.getByRole("link", { name: /hesabım/i }).first(),
  admin: (page: Page) =>
    page.getByRole("link", { name: /idarəetmə|admin/i }).first(),
};

export const wizardLocators = {
  cityOrRegion: (page: Page) =>
    page.getByLabel(/şəhər\s*\/\s*region|şəhər/i).first(),
  district: (page: Page) => page.getByLabel(/^rayon$|rayon/i).first(),
  microDistrict: (page: Page) =>
    page.getByLabel(/qəsəbə|mikrorayon|metro/i).first(),
  propertyType: (page: Page) =>
    page.getByLabel(/əmlakın növü|əmlak növü/i).first(),
  buildingProject: (page: Page) =>
    page.getByLabel(/bina layihəsi|layihə/i).first(),
  areaSqm: (page: Page) => page.getByLabel(/ümumi sahə|sahə\s*\(/i).first(),
  landSot: (page: Page) => page.getByLabel(/torpaq sahəsi|sot/i).first(),
  rooms: (page: Page) => page.getByLabel(/otaq sayı/i).first(),
  floor: (page: Page) => page.getByLabel(/^mərtəbə$/i).first(),
  totalFloors: (page: Page) =>
    page.getByLabel(/binanın mərtəbə sayı|ümumi mərtəbə/i).first(),
  hasElevator: (page: Page) => page.getByLabel(/lift/i).first(),
  documentType: (page: Page) =>
    page.getByLabel(/sənəd növü|sənəd/i).first(),
  repairLevel: (page: Page) =>
    page.getByLabel(/təmir səviyyəsi|təmir/i).first(),
  heatingType: (page: Page) =>
    page.getByLabel(/istilik sistemi|istilik/i).first(),
  isMortgageEligible: (page: Page) =>
    page.getByLabel(/ipotekaya yararlı/i).first(),
  photoInput: (page: Page) => page.locator('input[type="file"]').first(),
  isFurnishedToggle: (page: Page) =>
    page.getByLabel(/əşyalı|mebelli/i).first(),
  addFurnitureRowBtn: (page: Page) =>
    page.getByRole("button", { name: /əşya əlavə et|sətir əlavə et/i }).first(),
  submitValuationBtn: (page: Page) =>
    page.getByRole("button", { name: /bazar dəyərini hesabla|hesabla/i }).first(),
};

export const urlAnalyzerLocators = {
  urlInput: (page: Page) =>
    page
      .getByPlaceholder(/bina\.az|elan keçidini|link/i)
      .or(page.getByLabel(/elan linki|keçid|url/i))
      .first(),
  analyzeBtn: (page: Page) =>
    page.getByRole("button", { name: /elanı təhlil et|təhlil et/i }).first(),
  pasteToggleOrArea: (page: Page) =>
    page
      .getByLabel(/elan mətni|html yapışdır|mətn/i)
      .or(page.getByPlaceholder(/elan səhifəsinin mətnini|html|mətn/i))
      .first(),
};
