"use client";
import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSidebar } from "../context/SidebarContext";
import { ChevronDownIcon } from "../icons/index";
import {
  activeLinkPath,
  containsPath,
  isGroup,
  navigation,
  type NavNode,
} from "./navigation";

/** Reports the query string; kept apart so the sidebar itself never waits on Suspense. */
function SearchReader({ onChange }: { onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [search, onChange]);
  return null;
}

/** Animates between 0 and the content's natural height, nested groups included. */
function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered, closeMobileSidebar, toggleSidebar } = useSidebar();
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({});

  const showText = isExpanded || isHovered || isMobileOpen;
  const activePath = activeLinkPath(pathname, new URLSearchParams(search));

  // A new page opens the groups that hold it and closes the mobile drawer.
  useEffect(() => {
    setOpenOverrides({});
    closeMobileSidebar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  const isOpen = (key: string, node: NavNode) =>
    openOverrides[key] ?? containsPath(node, activePath);

  const toggle = (key: string, node: NavNode, topLevel: boolean) => {
    const next = !isOpen(key, node);
    setOpenOverrides((prev) => {
      const updated = { ...prev, [key]: next };
      // Top-level sections behave as an accordion: opening one closes the others.
      if (topLevel && next) {
        navigation.forEach((section) => {
          if (isGroup(section) && section.name !== key) updated[section.name] = false;
        });
      }
      return updated;
    });
  };

  const renderChildren = (nodes: NavNode[], parentKey: string) => (
    <ul className="mt-0.5 ml-7 space-y-0.5">
      {nodes.map((node) => {
        const key = `${parentKey}/${node.name}`;
        if (isGroup(node)) {
          const open = isOpen(key, node);
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => toggle(key, node, false)}
                aria-expanded={open}
                className={`menu-dropdown-item w-full cursor-pointer ${
                  containsPath(node, activePath) && !open
                    ? "menu-dropdown-item-active"
                    : "menu-dropdown-item-inactive"
                }`}
              >
                {node.name}
                <ChevronDownIcon
                  className={`ml-auto size-3.5 shrink-0 text-[#62636d] transition-transform duration-200 ${
                    open ? "rotate-180" : ""
                  }`}
                />
              </button>
              <Collapse open={open}>
                <div className="-ml-3">{renderChildren(node.children, key)}</div>
              </Collapse>
            </li>
          );
        }
        return (
          <li key={key}>
            <Link
              href={node.path}
              className={`menu-dropdown-item ${
                node.path === activePath ? "menu-dropdown-item-active" : "menu-dropdown-item-inactive"
              }`}
            >
              {node.name}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <aside
      className={`fixed left-0 top-0 z-50 flex h-dvh flex-col overflow-hidden border border-[#e7e7eb] bg-[#fbfbfc] px-3 text-[#101115] transition-all duration-300 ease-in-out lg:left-2.5 lg:top-2.5 lg:h-[calc(100dvh-20px)] lg:rounded-2xl dark:border-gray-800 dark:bg-gray-900 dark:text-white
        ${showText ? "w-[248px]" : "w-[68px]"}
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Suspense fallback={null}>
        <SearchReader onChange={setSearch} />
      </Suspense>
      <div className={`px-2 pt-5 pb-4 flex ${showText ? "justify-start" : "lg:justify-center"}`}>
        <Link href="/" className="text-xl font-semibold tracking-wide text-gray-900 dark:text-white">
          {showText ? "MARTE" : "M"}
        </Link>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 no-scrollbar">
        <nav>
          <ul className="flex flex-col gap-0.5">
            {navigation.map((section) => {
              const key = section.name;
              const holdsActive = isGroup(section)
                ? containsPath(section, activePath)
                : section.path === activePath;
              const open = isGroup(section) && isOpen(key, section);
              const highlighted = isGroup(section) ? open || (holdsActive && !showText) : holdsActive;
              const itemClass = `menu-item group cursor-pointer ${
                highlighted ? "menu-item-active" : "menu-item-inactive"
              } ${showText ? "lg:justify-start" : "lg:justify-center"}`;
              const icon = (
                <span
                  className={`flex size-[18px] shrink-0 items-center justify-center [&>svg]:shrink-0 [&>svg]:scale-75 ${
                    highlighted || holdsActive ? "menu-item-icon-active" : "menu-item-icon-inactive"
                  }`}
                >
                  {section.icon}
                </span>
              );

              if (!isGroup(section)) {
                return (
                  <li key={key}>
                    <Link href={section.path} className={itemClass} title={showText ? undefined : section.name}>
                      {icon}
                      {showText && <span className="menu-item-text">{section.name}</span>}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => toggle(key, section, true)}
                    aria-expanded={open}
                    className={itemClass}
                    title={showText ? undefined : section.name}
                  >
                    {icon}
                    {showText && <span className="menu-item-text">{section.name}</span>}
                    {showText && (
                      <ChevronDownIcon
                        className={`ml-auto size-4 shrink-0 text-[#62636d] transition-transform duration-200 ${
                          open ? "rotate-180" : ""
                        }`}
                      />
                    )}
                  </button>
                  {showText && (
                    <Collapse open={open}>{renderChildren(section.children, key)}</Collapse>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      <button
        type="button"
        onClick={toggleSidebar}
        className={`mb-3 hidden h-10 shrink-0 cursor-pointer items-center gap-3 rounded-[10px] px-3 text-sm text-[#62636d] hover:bg-gray-100 lg:flex dark:text-gray-400 dark:hover:bg-white/5 ${showText ? "" : "justify-center"}`}
        aria-label={isExpanded ? "მენიუს ჩაკეცვა" : "მენიუს გაშლა"}
        title={isExpanded ? "მენიუს ჩაკეცვა" : "მენიუს გაშლა"}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
          <path d={isExpanded ? "M11 7l-5 5 5 5M18 7l-5 5 5 5" : "M13 7l5 5-5 5M6 7l5 5-5 5"} />
        </svg>
        {showText && <span>{isExpanded ? "ჩაკეცვა" : "გაშლა"}</span>}
      </button>
    </aside>
  );
};

export default AppSidebar;
