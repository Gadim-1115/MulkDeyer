import "server-only";
import { z } from "zod";
import { sanitizeHttpUrl } from "@/lib/security/sanitize";
import { FURNITURE_MAX_QTY } from "@/lib/valuation/furniture";

export const FurnitureItemInputSchema = z.strictObject({
  category: z.enum([
    "metbex",
    "qonaq_otagi",
    "yataq_otagi",
    "meiset_texnikasi",
    "kombi_istilik",
    "ofis_diger",
  ]),
  nameAz: z.string().trim().min(1).max(80).optional(),
  brandTier: z.enum(["ekonom", "standart", "premium"]),
  condition: z.enum([
    "yeni_ela",
    "yaxsi",
    "orta",
    "kohne_temire_ehtiyacli",
  ]),
  ageYears: z.number().int().min(0).max(50),
  quantity: z.number().int().min(1).max(20),
});

export const ManualValuationInputSchema = z
  .strictObject({
    cityOrRegion: z
      .string()
      .trim()
      .min(2, "Şəhər və ya region seçilməlidir")
      .max(80),
    district: z.string().trim().max(80).optional().nullable(),
    microDistrict: z.string().trim().max(80).optional().nullable(),
    streetAddress: z.string().trim().max(160).optional().nullable(),
    metroMinutes: z.number().int().min(0).max(120).optional(),
    propertyType: z.enum([
      "yeni_tikili",
      "kohne_tikili",
      "heyet_evi",
      "bag_evi",
      "ofis_kommersiya",
    ]),
    buildingProject: z
      .enum([
        "stalinka",
        "minsk",
        "leninqrad",
        "kiyev",
        "eksperimental",
        "xrusov",
      ])
      .optional(),
    areaSqm: z
      .number()
      .finite()
      .min(10, "Ümumi sahə minimum 10 m² olmalıdır")
      .max(5000, "Ümumi sahə maksimum 5000 m² ola bilər"),
    areaProfile: z
      .enum(["cixaris_xalis", "elan_umumi", "mtk_muqavile"])
      .optional(),
    deedAreaSqm: z
      .number()
      .finite()
      .min(8, "Çıxarışdakı sahə minimum 8 m² olmalıdır")
      .max(5000, "Çıxarışdakı sahə maksimum 5000 m² ola bilər")
      .optional()
      .nullable(),
    balconyAreaSqm: z
      .number()
      .finite()
      .min(0, "Eyvan sahəsi mənfi ola bilməz")
      .max(500, "Eyvan sahəsi maksimum 500 m² ola bilər")
      .optional()
      .nullable(),
    landSot: z
      .number()
      .finite()
      .min(0.5, "Torpaq sahəsi minimum 0.5 sot olmalıdır")
      .max(200, "Torpaq sahəsi maksimum 200 sot ola bilər")
      .optional(),
    rooms: z
      .number()
      .int()
      .min(1, "Otaq sayı minimum 1 olmalıdır")
      .max(20, "Otaq sayı maksimum 20 ola bilər"),
    floor: z.number().int().min(-1).max(60).optional(),
    totalFloors: z.number().int().min(1).max(60).optional(),
    hasElevator: z.boolean().optional(),
    documentType: z.enum(["cixaris", "muqavile", "belediyye", "senedsiz"]),
    repairLevel: z.enum(["temirsiz", "orta", "yaxsi", "ela_dizayner"]),
    heatingType: z.enum(["kombi", "merkezi", "kondisioner", "yoxdur"]).optional(),
    ceilingHeightM: z.number().finite().min(2.2).max(6.0).optional(),
    buildingAgeYears: z.number().int().min(0).max(120).optional(),
    viewType: z.enum(["deniz", "park", "seher_heyet"]).optional(),
    parkingType: z.enum(["yeralti_qaraj", "heyet_parkinq", "yoxdur"]).optional(),
    isMortgageEligible: z.boolean().optional(),
    isFurnished: z.boolean(),
    quickFurnishedMode: z.boolean().optional(),
    quickFurnitureCondition: z
      .enum(["yeni_ela", "yaxsi", "orta", "kohne_temire_ehtiyacli"])
      .optional(),
    furnitureItems: z.array(FurnitureItemInputSchema).max(30).optional(),
    photoIds: z.array(z.string().uuid()).max(20).optional(),
    askingPriceAzn: z.number().finite().positive().max(100_000_000).optional(),
    sourceUrl: z
      .string()
      .trim()
      .max(2048)
      .refine((v) => sanitizeHttpUrl(v) !== null, "Düzgün HTTP/HTTPS link daxil edin")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const isMultiFloorBuilding =
      data.propertyType === "yeni_tikili" ||
      data.propertyType === "kohne_tikili" ||
      data.propertyType === "ofis_kommersiya";

    if (isMultiFloorBuilding) {
      if (data.floor === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["floor"],
          message: "Mərtəbə daxil edilməlidir",
        });
      }
      if (data.totalFloors === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["totalFloors"],
          message: "Binanın ümumi mərtəbə sayı daxil edilməlidir",
        });
      }
    }

    if (data.floor !== undefined) {
      if (data.floor === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["floor"],
          message: "Mərtəbə 0 ola bilməz",
        });
      } else if (data.floor < 1 && data.propertyType !== "ofis_kommersiya") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["floor"],
          message: "Yaşayış əmlakı üçün mərtəbə minimum 1 olmalıdır",
        });
      }
      if (data.totalFloors !== undefined && data.floor > data.totalFloors) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["floor"],
          message: "Mərtəbə binanın ümumi mərtəbə sayından böyük ola bilməz",
        });
      }
    }

    if (
      (data.propertyType === "heyet_evi" || data.propertyType === "bag_evi") &&
      (data.landSot === undefined || data.landSot <= 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["landSot"],
        message: "Həyət evi və bağ evi üçün torpaq sahəsi (sot) daxil edilməlidir",
      });
    }

    if (data.propertyType === "kohne_tikili" && !data.buildingProject) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["buildingProject"],
        message: "Köhnə tikili üçün bina layihəsi seçilməlidir",
      });
    }

    if (data.buildingProject !== undefined && data.propertyType !== "kohne_tikili") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["buildingProject"],
        message: "Bina layihəsi yalnız köhnə tikili üçün göstərilə bilər",
      });
    }

    if (data.isMortgageEligible === true && data.documentType !== "cixaris") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isMortgageEligible"],
        message: "İpoteka üçün Çıxarış (Kupça) tələb olunur",
      });
    }

    if (
      !data.isFurnished &&
      data.furnitureItems &&
      data.furnitureItems.length > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["furnitureItems"],
        message: "Əşyasız əmlak üçün əşya siyahısı göndərilə bilməz",
      });
    }

    if (data.furnitureItems) {
      data.furnitureItems.forEach((item, index) => {
        const maxQty = FURNITURE_MAX_QTY[item.category];
        if (item.quantity > maxQty) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["furnitureItems", index, "quantity"],
            message: `Bu kateqoriya üçün maksimum say ${maxQty}-dir`,
          });
        }
      });
    }

    if (
      data.deedAreaSqm !== undefined &&
      data.deedAreaSqm !== null &&
      data.deedAreaSqm > data.areaSqm
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deedAreaSqm"],
        message: "Çıxarışdakı xalis sahə ümumi sahədən böyük ola bilməz",
      });
    }

    if (
      data.balconyAreaSqm !== undefined &&
      data.balconyAreaSqm !== null &&
      data.balconyAreaSqm >= data.areaSqm * 0.6
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["balconyAreaSqm"],
        message: "Eyvan/balkon sahəsi ümumi sahənin 60%-dən çox ola bilməz",
      });
    }
  });

export const UrlOverridesSchema = z
  .strictObject({
    cityOrRegion: z.string().trim().min(2).max(80).optional(),
    district: z.string().trim().max(80).optional().nullable(),
    microDistrict: z.string().trim().max(80).optional().nullable(),
    streetAddress: z.string().trim().max(160).optional().nullable(),
    metroMinutes: z.number().int().min(0).max(120).optional(),
    propertyType: z
      .enum([
        "yeni_tikili",
        "kohne_tikili",
        "heyet_evi",
        "bag_evi",
        "ofis_kommersiya",
      ])
      .optional(),
    buildingProject: z
      .enum([
        "stalinka",
        "minsk",
        "leninqrad",
        "kiyev",
        "eksperimental",
        "xrusov",
      ])
      .optional(),
    areaSqm: z.number().finite().min(10).max(5000).optional(),
    areaProfile: z
      .enum(["cixaris_xalis", "elan_umumi", "mtk_muqavile"])
      .optional(),
    deedAreaSqm: z.number().finite().min(8).max(5000).optional().nullable(),
    balconyAreaSqm: z.number().finite().min(0).max(500).optional().nullable(),
    landSot: z.number().finite().min(0.5).max(200).optional(),
    rooms: z.number().int().min(1).max(30).optional(),
    floor: z.number().int().min(-1).max(60).optional(),
    totalFloors: z.number().int().min(1).max(60).optional(),
    hasElevator: z.boolean().optional(),
    documentType: z
      .enum(["cixaris", "muqavile", "belediyye", "senedsiz", "namelum"])
      .optional(),
    repairLevel: z
      .enum(["temirsiz", "orta", "yaxsi", "ela_dizayner"])
      .optional(),
    heatingType: z
      .enum(["kombi", "merkezi", "kondisioner", "yoxdur"])
      .optional(),
    ceilingHeightM: z.number().finite().min(2.2).max(6.0).optional(),
    buildingAgeYears: z.number().int().min(0).max(120).optional(),
    viewType: z.enum(["deniz", "park", "seher_heyet"]).optional(),
    parkingType: z
      .enum(["yeralti_qaraj", "heyet_parkinq", "yoxdur"])
      .optional(),
    isMortgageEligible: z.boolean().optional(),
    askingPriceAzn: z
      .number()
      .finite()
      .positive()
      .max(100_000_000)
      .optional()
      .nullable(),
  })
  .superRefine((ov, ctx) => {
    if (ov.floor !== undefined) {
      if (ov.floor === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["floor"],
          message: "Mərtəbə 0 ola bilməz",
        });
      }
      if (ov.totalFloors !== undefined && ov.floor > ov.totalFloors) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["floor"],
          message: "Mərtəbə binanın ümumi mərtəbə sayından böyük ola bilməz",
        });
      }
    }
    if (
      ov.isMortgageEligible === true &&
      ov.documentType !== undefined &&
      ov.documentType !== "cixaris"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isMortgageEligible"],
        message: "İpoteka üçün Çıxarış (Kupça) tələb olunur",
      });
    }

    if (
      ov.areaSqm !== undefined &&
      ov.deedAreaSqm !== undefined &&
      ov.deedAreaSqm !== null &&
      ov.deedAreaSqm > ov.areaSqm
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deedAreaSqm"],
        message: "Çıxarışdakı xalis sahə ümumi sahədən böyük ola bilməz",
      });
    }

    if (
      ov.areaSqm !== undefined &&
      ov.balconyAreaSqm !== undefined &&
      ov.balconyAreaSqm !== null &&
      ov.balconyAreaSqm >= ov.areaSqm * 0.6
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["balconyAreaSqm"],
        message: "Eyvan/balkon sahəsi ümumi sahənin 60%-dən çox ola bilməz",
      });
    }
  });

export const urlValuationRequestSchema = z
  .strictObject({
    url: z.string().trim().min(1).max(2048).optional(),
    pastedContent: z.string().trim().min(10).max(500_000).optional(),
    pastedHtml: z.string().trim().min(10).max(500_000).optional(),
    demoPresetId: z.string().trim().min(1).max(64).optional(),
    overrides: UrlOverridesSchema.optional(),
    isFurnished: z.boolean().optional(),
    quickFurnishedMode: z.boolean().optional(),
    quickFurnitureCondition: z
      .enum(["yeni_ela", "yaxsi", "orta", "kohne_temire_ehtiyacli"])
      .optional(),
    furnitureItems: z.array(FurnitureItemInputSchema).max(30).optional(),
    photoIds: z.array(z.string().uuid()).max(20).optional(),
    previewOnly: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      !data.url &&
      !data.pastedContent &&
      !data.pastedHtml &&
      !data.demoPresetId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message:
          "Elan linki, yapışdırılmış elan mətni/HTML və ya nümunə elan seçilməlidir",
      });
    }

    if (
      data.isFurnished === false &&
      data.furnitureItems &&
      data.furnitureItems.length > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["furnitureItems"],
        message: "Əşyasız əmlak üçün əşya siyahısı göndərilə bilməz",
      });
    }

    if (data.furnitureItems) {
      data.furnitureItems.forEach((item, index) => {
        const maxQty = FURNITURE_MAX_QTY[item.category];
        if (item.quantity > maxQty) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["furnitureItems", index, "quantity"],
            message: `Bu kateqoriya üçün maksimum say ${maxQty}-dir`,
          });
        }
      });
    }
  });
