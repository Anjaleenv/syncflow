"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
export default function AccountMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<{ name: string; avatar?: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    function refresh() {
      fetch("/api/auth/me", { cache: "no-store" })
        .then(async (response) => {
          const user = response.ok ? await response.json() : null;
          if (active) setUser(user);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    refresh();
    window.addEventListener("account:updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("account:updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [pathname]);
  async function logout() {
    setError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error();
      setUser(null);
      router.push("/login");
      router.refresh();
    } catch {
      setError("Unable to log out. Try again.");
    }
  }
  if (loading) return <span aria-label="Loading account">…</span>;
  return user ? (
    <>
      <Link
        href="/dashboard"
        className="inline-flex min-w-0 shrink-0 items-center gap-2 whitespace-nowrap"
      >
        {user.avatar && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.avatar}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover"
          />
        )}
        <span className="max-w-32 truncate" title={user.name}>
          {user.name}
        </span>
      </Link>
      <Link href="/settings" className="whitespace-nowrap">
        Profile
      </Link>
      <button className="whitespace-nowrap" onClick={logout}>
        Log out
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  ) : (
    <>
      <Link href="/login">Log in</Link>
      <Link href="/signup">Sign up</Link>
    </>
  );
}
