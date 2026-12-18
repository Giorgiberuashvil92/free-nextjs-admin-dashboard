"use client";

import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";

/** Who is signed in, and the way out. */
export default function UserDropdown() {
  const router = useRouter();
  const [name, setName] = useState("");

  useEffect(() => {
    fetch("/api/admin/auth/me")
      .then((r) => r.json())
      .then((d: { user?: { displayName?: string } | null }) => setName(d?.user?.displayName || "ადმინი"))
      .catch(() => setName("ადმინი"));
  }, []);

  const logout = async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/signin");
    router.refresh();
  };

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-gradient-to-br from-[#d6d0fb] to-[#ffdcc6] text-base text-[#101115]" aria-hidden="true">
        {name.charAt(0)}
      </span>
      <span className="hidden max-w-40 truncate font-medium sm:block dark:text-white">{name}</span>
      <button type="button" onClick={logout} className="min-h-10 rounded-[10px] px-3 text-[#4a4b53] hover:bg-white dark:text-gray-400 dark:hover:bg-white/5">
        გასვლა
      </button>
    </div>
  );
}
