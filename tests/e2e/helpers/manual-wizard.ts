import type { APIRequestContext, APIResponse, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { UploadFilePayload } from "../fixtures/media";
import type {
  FurnitureItemInput,
  ManualValuationInput,
} from "../fixtures/test-data";
import { selectOptionResilient, wizardLocators } from "./locators";

export async function fillManualValuationForm(
  page: Page,
  input: ManualValuationInput,
): Promise<void> {
  await selectOptionResilient(wizardLocators.cityOrRegion(page), input.cityOrRegion);

  if (input.district) {
    const districtEl = wizardLocators.district(page);
    await expect(districtEl).toBeVisible();
    await selectOptionResilient(districtEl, input.district);
  }

  if (input.microDistrict) {
    const microEl = wizardLocators.microDistrict(page);
    if ((await microEl.count()) > 0 && (await microEl.isVisible())) {
      await selectOptionResilient(microEl, input.microDistrict);
    }
  }

  await selectOptionResilient(
    wizardLocators.propertyType(page),
    input.propertyType,
  );

  if (input.buildingProject) {
    const projEl = wizardLocators.buildingProject(page);
    await expect(projEl).toBeVisible();
    await selectOptionResilient(projEl, input.buildingProject);
  }

  await wizardLocators.areaSqm(page).fill(String(input.areaSqm));

  if (input.landSot !== undefined) {
    const landEl = wizardLocators.landSot(page);
    await expect(landEl).toBeVisible();
    await landEl.fill(String(input.landSot));
  }

  await wizardLocators.rooms(page).fill(String(input.rooms));

  if (input.floor !== undefined) {
    const floorEl = wizardLocators.floor(page);
    if ((await floorEl.count()) > 0 && (await floorEl.isVisible())) {
      await floorEl.fill(String(input.floor));
    }
  }

  if (input.totalFloors !== undefined) {
    const totalEl = wizardLocators.totalFloors(page);
    if ((await totalEl.count()) > 0 && (await totalEl.isVisible())) {
      await totalEl.fill(String(input.totalFloors));
    }
  }

  await selectOptionResilient(
    wizardLocators.documentType(page),
    input.documentType,
  );
  await selectOptionResilient(
    wizardLocators.repairLevel(page),
    input.repairLevel,
  );

  if (input.heatingType) {
    const heatEl = wizardLocators.heatingType(page);
    if ((await heatEl.count()) > 0 && (await heatEl.isVisible())) {
      await selectOptionResilient(heatEl, input.heatingType);
    }
  }
}

export async function uploadPhotosInWizard(
  page: Page,
  files: UploadFilePayload[],
): Promise<void> {
  const input = wizardLocators.photoInput(page);
  await input.setInputFiles(
    files.map((f) => ({
      name: f.name,
      mimeType: f.mimeType,
      buffer: f.buffer,
    })),
  );
}

export async function addFurnitureItemsInWizard(
  page: Page,
  items: FurnitureItemInput[],
): Promise<void> {
  const toggle = wizardLocators.isFurnishedToggle(page);
  const tagName = await toggle.evaluate((el) => el.tagName.toLowerCase());
  if (tagName === "input") {
    const checked = await toggle.isChecked();
    if (!checked) await toggle.check();
  } else {
    const ariaChecked = await toggle.getAttribute("aria-checked");
    if (ariaChecked !== "true") await toggle.click();
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const addBtn = wizardLocators.addFurnitureRowBtn(page);
    if (i > 0 || (await page.getByLabel(/kateqoriya/i).count()) === 0) {
      await addBtn.click();
    }
    const catEl = page.getByLabel(/kateqoriya/i).nth(i);
    const brandEl = page.getByLabel(/brend/i).nth(i);
    const condEl = page.getByLabel(/vəziyyət/i).nth(i);
    const ageEl = page.getByLabel(/[iİ]stifadə müddəti/i).nth(i);
    const qtyEl = page.getByLabel(/^say$|miqdar/i).nth(i);

    await selectOptionResilient(catEl, item.category);
    await selectOptionResilient(brandEl, item.brandTier);
    await selectOptionResilient(condEl, item.condition);
    await ageEl.fill(String(item.ageYears));
    await qtyEl.fill(String(item.quantity));
  }
}

export async function submitManualValuationInWizard(page: Page): Promise<void> {
  await wizardLocators.submitValuationBtn(page).click();
  await expect(
    page
      .getByText(/qiymətləndirmə hesabatı|təxmini bazar dəyəri/i)
      .first(),
  ).toBeVisible({ timeout: 15_000 });
}

export async function submitManualValuationApi(
  context: APIRequestContext,
  input: ManualValuationInput,
): Promise<{ response: APIResponse; body: Record<string, unknown> }> {
  const response = await context.post("/api/valuations/manual", {
    data: input,
  });
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  return { response, body };
}

export async function uploadPhotoApi(
  context: APIRequestContext,
  file: UploadFilePayload,
): Promise<{ response: APIResponse; body: Record<string, unknown> }> {
  const response = await context.post("/api/uploads", {
    multipart: {
      file: {
        name: file.name,
        mimeType: file.mimeType,
        buffer: file.buffer,
      },
    },
  });
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  return { response, body };
}
