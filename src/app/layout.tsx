import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar, type NavbarUser } from "@/components/layout/Navbar";
import { getOptionalSession } from "@/lib/auth/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "MülkDəyər — Azərbaycan Daşınmaz Əmlak Qiymətləndirmə Platforması",
  description:
    "Bakı və Azərbaycan regionları üzrə mənzil, həyət evi, bağ evi və kommersiya obyektlərinin AZN ilə dəqiq qiymətləndirilməsi.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  let navUser: NavbarUser | null = null;
  try {
    const session = await getOptionalSession();
    if (session) {
      navUser = {
        fullName: session.fullName,
        role: session.role,
        credits: session.credits,
      };
    }
  } catch {
    navUser = null;
  }

  return (
    <html lang="az">
      <body className="flex min-h-screen flex-col bg-slate-50 text-slate-900 antialiased">
        <Navbar user={navUser} />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
