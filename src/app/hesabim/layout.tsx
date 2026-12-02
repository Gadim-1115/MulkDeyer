import type { ReactNode } from "react";
import { AccountTabs } from "@/components/account/AccountTabs";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 print:hidden">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Şəxsi kabinet</h1>
      </div>
      <AccountTabs />
      <div className="pt-6">{children}</div>
    </div>
  );
}
