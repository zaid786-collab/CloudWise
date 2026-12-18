"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudWiseMark } from "./icons";

const NAV_LINKS = [
  { href: "/", label: "Advisor" },
  { href: "/compare", label: "Compare" },
  { href: "/how-we-decide", label: "How We Decide" },
];

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  headerActions,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-[#F5F2E9] text-[#292D29]">
      {/* Simple Top Bar */}
      <header className="border-b border-[#292D29]/10 bg-[#FBF9F4] print:hidden">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <CloudWiseMark className="h-8 w-8" />
            <span className="font-editorial text-[17px] font-bold tracking-tight text-[#292D29]">
              CloudWise
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-1.5">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/" || pathname.startsWith("/scenario/")
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "bg-[#315C48] text-[#F5F2E9]"
                      : "text-[#5A6059] hover:bg-[#E6E9DF] hover:text-[#292D29]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Focused Editorial Content */}
      <main className="mx-auto max-w-[1040px] px-4 py-7 sm:px-6 sm:py-9">
        <div className="mb-7 flex flex-col gap-4 border-b border-[#292D29]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#292D29] sm:text-[1.85rem]">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-[14.5px] text-[#5A6059]">{subtitle}</p>
            )}
          </div>
          {headerActions && <div className="shrink-0">{headerActions}</div>}
        </div>

        {children}
      </main>
    </div>
  );
}
