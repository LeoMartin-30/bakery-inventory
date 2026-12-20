import { Suspense } from "react";
import { authConfig } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  const { email } = authConfig();
  return (
    <div className="mx-auto mt-10 max-w-sm overflow-hidden rounded-3xl border border-line bg-surface shadow-sm lg:mt-20">
      <div className="banner-inventory px-6 pt-8 pb-6 text-white">
        <h1 className="text-3xl font-bold tracking-tight">Fournil</h1>
        <p className="mt-1 text-sm opacity-90">Inventaire des stocks par photo</p>
      </div>
      <div className="p-6">
        <Suspense fallback={null}>
          <LoginForm searchParams={searchParams} askEmail={Boolean(email)} />
        </Suspense>
      </div>
    </div>
  );
}
