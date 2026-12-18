"use client";

import Link from "next/link";
import React from "react";
import { ThemeToggleButton } from "@/components/common/ThemeToggleButton";
import UserDropdown from "@/components/header/UserDropdown";
import { useSidebar } from "@/context/SidebarContext";

const AppHeader: React.FC = () => {
  const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();
  const toggle = () => (window.innerWidth >= 1024 ? toggleSidebar() : toggleMobileSidebar());

  return (
    <header className="flex items-center justify-between gap-3 px-3 pt-2.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={isMobileOpen ? "მენიუს დახურვა" : "მენიუს ჩაკეცვა ან გაშლა"}
          className="grid h-10 w-10 place-items-center rounded-[10px] text-[#62636d] hover:bg-white dark:text-gray-400 dark:hover:bg-white/5"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            {isMobileOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h10M4 17h16" />}
          </svg>
        </button>
        <Link href="/" className="font-semibold tracking-wide lg:hidden dark:text-white">MARTE</Link>
      </div>
      <div className="flex items-center gap-3">
        <ThemeToggleButton />
        <UserDropdown />
      </div>
    </header>
  );
};

export default AppHeader;
