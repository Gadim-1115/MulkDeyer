import "server-only";
import { z } from "zod";

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

export const emailSchema = z
  .string({ error: "E-poçt ünvanı daxil edilməlidir" })
  .trim()
  .toLowerCase()
  .max(254, "E-poçt ünvanı çox uzundur")
  .pipe(z.email("E-poçt ünvanı düzgün formatda deyil"));

export const passwordSchema = z
  .string({ error: "Şifrə daxil edilməlidir" })
  .min(8, "Şifrə ən azı 8 simvol olmalıdır")
  .max(128, "Şifrə ən çox 128 simvol ola bilər")
  .regex(/[A-Za-zƏəİıÖöÜüĞğŞşÇç]/, "Şifrədə ən azı bir hərf olmalıdır")
  .regex(/[0-9]/, "Şifrədə ən azı bir rəqəm olmalıdır");

export const fullNameSchema = z
  .string({ error: "Ad soyad daxil edilməlidir" })
  .trim()
  .min(2, "Ad soyad ən azı 2 simvol olmalıdır")
  .max(100, "Ad soyad ən çox 100 simvol ola bilər")
  .refine((v) => !CONTROL_CHARS_REGEX.test(v), "Ad soyadda icazə verilməyən simvollar var");

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()\-]{7,20}$/, "Telefon nömrəsi düzgün formatda deyil");

export const RegisterSchema = z.strictObject({
  fullName: fullNameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const LoginSchema = z.strictObject({
  email: emailSchema,
  // Do not enforce complexity on login: only presence & sane length.
  password: z.string().min(1, "Şifrə daxil edilməlidir").max(128),
});

export const ForgotPasswordSchema = z.strictObject({
  email: emailSchema,
});

export const ResetPasswordSchema = z.strictObject({
  token: z.string().trim().min(16, "Token yanlışdır").max(256, "Token yanlışdır"),
  password: passwordSchema,
});

export const ProfileUpdateSchema = z
  .strictObject({
    fullName: fullNameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    preferredRegion: z
      .string()
      .trim()
      .max(80)
      .refine((v) => !CONTROL_CHARS_REGEX.test(v), "Region adında icazə verilməyən simvollar var")
      .nullable()
      .optional(),
  })
  .refine(
    (v) => v.fullName !== undefined || v.phone !== undefined || v.preferredRegion !== undefined,
    "Yeniləmək üçün ən azı bir sahə göndərilməlidir",
  );

export const ChangePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, "Cari şifrə daxil edilməlidir").max(128),
  newPassword: passwordSchema,
});

export const FavoriteCreateSchema = z.strictObject({
  valuationId: z.uuid("Qiymətləndirmə identifikatoru düzgün deyil"),
  note: z
    .string()
    .trim()
    .max(500, "Qeyd ən çox 500 simvol ola bilər")
    .refine((v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v), "Qeyddə icazə verilməyən simvollar var")
    .nullable()
    .optional(),
});

export const FavoriteUpdateSchema = z.strictObject({
  note: z
    .string()
    .trim()
    .max(500, "Qeyd ən çox 500 simvol ola bilər")
    .refine((v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v), "Qeyddə icazə verilməyən simvollar var")
    .nullable(),
});
