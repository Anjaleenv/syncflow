"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import AppNavbar from "./AppNavbar";
import styles from "./AppFrame.module.css";

export default function AppFrame({ children }: { children: ReactNode }) {
  const showNavbar = usePathname() !== "/";
  const frame = useRef<HTMLDivElement>(null);
  const navbar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = frame.current,
      header = navbar.current;
    if (!container || !header) return;
    // Account loading and responsive wrapping can both change the navbar height.
    const measure = () =>
      container.style.setProperty(
        "--app-navbar-height",
        `${header.getBoundingClientRect().height}px`,
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, [showNavbar]);
  if (!showNavbar) return children;
  return (
    <div ref={frame} className={styles.frame}>
      <div ref={navbar} className={styles.navbar}>
        <AppNavbar />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
