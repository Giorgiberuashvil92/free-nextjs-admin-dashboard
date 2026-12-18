"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { analyticsTabs } from "./navigation";

/** One "ანალიტიკა" menu item covers these pages; this bar moves between them. */
export default function AnalyticsTabs() {
  const pathname = usePathname();
  if (!analyticsTabs.some((tab) => tab.path === pathname)) return null;
  return (
    <nav aria-label="ანალიტიკა" className="mb-5 flex flex-wrap gap-0.5 border-b border-[#e7e7eb] pb-3 dark:border-gray-800">
      {analyticsTabs.map((tab) => (
        <Link
          key={tab.path}
          href={tab.path}
          aria-current={tab.path === pathname ? "page" : undefined}
          className={`flex min-h-10 items-center rounded-[10px] px-3.5 text-sm ${
            tab.path === pathname
              ? "bg-[#ebebee] font-medium text-[#101115] dark:bg-white/10 dark:text-white"
              : "text-[#4a4b53] hover:bg-[#f1f1f3] dark:text-gray-400 dark:hover:bg-white/5"
          }`}
        >
          {tab.name}
        </Link>
      ))}
    </nav>
  );
}
