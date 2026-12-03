"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard } from "lucide-react";
import AccountMenu from "./AccountMenu";
import ThemeToggle from "./ThemeToggle";
import styles from "./AppNavbar.module.css";

export default function AppNavbar() {
  const pathname = usePathname();
  const whiteboard = pathname === "/board" || pathname === "/dashboard";
  const meetings = pathname === "/meetings" || pathname.startsWith("/room/");
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="SyncFlow home">
        <span className={styles.logo}>
          <LayoutDashboard size={21} strokeWidth={2} />
        </span>
        SyncFlow<span className={styles.brandDot}>.</span>
      </Link>
      <nav aria-label="Main navigation" className={styles.nav}>
        <Link href="/dashboard" aria-current={whiteboard ? "page" : undefined}>
          Whiteboard
        </Link>
        <Link href="/meetings" aria-current={meetings ? "page" : undefined}>
          Meetings
        </Link>
        <Link
          href="/chat"
          aria-current={pathname === "/chat" ? "page" : undefined}
        >
          Chat
        </Link>
        <AccountMenu />
        <ThemeToggle />
        <Link className={styles.cta} href="/signup">
          Get started
        </Link>
      </nav>
    </header>
  );
}
