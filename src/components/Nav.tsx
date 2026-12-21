"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Icon = (props: { active: boolean }) => React.ReactNode;

const svg = (children: React.ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

const Home: Icon = () => svg(<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" />);
const Calendar: Icon = () => svg(<><rect x="4" y="5" width="16" height="15.5" rx="2" /><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4" /></>);
const Chart: Icon = () => svg(<><path d="M4 20h16" /><path d="M7 16v-5M12 16V7M17 16v-8" /></>);
const Dots: Icon = () => svg(<><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></>);

const LINKS: { href: string; label: string; icon?: Icon }[] = [
  { href: "/", label: "Today", icon: Home },
  { href: "/plan", label: "Plan", icon: Calendar },
  { href: "/log", label: "Log" },
  { href: "/insights", label: "Insights", icon: Chart },
  { href: "/more", label: "More", icon: Dots },
];

const MORE = ["/more", "/history", "/income", "/bank", "/cycles", "/recurring", "/reserves", "/todos", "/settings", "/wishlist", "/guide", "/split", "/allocate"];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/more") return MORE.some((p) => pathname.startsWith(p));
  return pathname.startsWith(href);
}

/**
 * Bottom bar on phones, within thumb reach. Logging spending, the thing done
 * most, sits in the middle as a raised button.
 */
export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="nav">
      <ul className="mx-auto flex max-w-3xl items-end">
        {LINKS.map((l) => {
          const active = isActive(pathname, l.href);
          if (l.href === "/log") {
            return (
              <li key={l.href} className="flex-1">
                <Link href="/log" aria-current={active ? "page" : undefined} className="nav-link nav-log" data-tour="nav-log">
                  <span className="nav-log-button" aria-hidden="true">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                  <span>Log</span>
                </Link>
              </li>
            );
          }
          const Icon = l.icon ?? Dots;
          return (
            <li key={l.href} className="flex-1">
              <Link href={l.href} aria-current={active ? "page" : undefined} className="nav-link">
                <Icon active={active} />
                <span>{l.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
