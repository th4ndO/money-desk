import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata = { title: "More" };

// Each link gets its own colour so the list is quick to scan.
const LINKS = [
  { href: "/history", label: "History", color: "#0e7490", icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2" },
  { href: "/income", label: "Income", color: "#16a34a", icon: "M12 3.5v10m0 0-3.5-3.5M12 13.5l3.5-3.5M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" },
  { href: "/cycles", label: "Cycles", color: "#047857", icon: "M4 6.5h16M4 6.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6.5M4 6.5 5.5 4h13L20 6.5M8 11h3m-3 4h6" },
  { href: "/allocate", label: "Allocate", color: "#0d9488", icon: "M12 4v16M4 12h16M7 7l10 10M17 7 7 17" },
  { href: "/split", label: "Save & spend", color: "#16a34a", icon: "M12 3v18M17 6.5c-.8-1.4-2.6-2.5-5-2.5-3 0-5 1.5-5 3.7 0 5 10 2.6 10 7.6 0 2.2-2 3.7-5 3.7-2.6 0-4.5-1.2-5.2-2.8" },
  { href: "/guide", label: "Guide", color: "#65a30d", icon: "M12 17.5v.01M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8v.5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" },
  { href: "/recurring", label: "Recurring", color: "#059669", icon: "M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" },
  { href: "/reserves", label: "Reserves", color: "#0f766e", icon: "M5 10h14v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM3.5 6.5h17V10h-17zM12 6.5V20M12 6.5C10 3 7 3.5 7 5.3c0 1.2 2.2 1.2 5 1.2zm0 0c2-3.5 5-3 5-1.2 0 1.2-2.2 1.2-5 1.2z" },
  { href: "/wishlist", label: "Wish list", color: "#15803d", icon: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" },
  { href: "/todos", label: "To do", color: "#4d7c0f", icon: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" },
  { href: "/settings", label: "Settings", color: "#475569", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" },
];

export default function MorePage() {
  return (
    <div>
      <PageHeader title="More">
        <ThemeToggle />
      </PageHeader>
      <ul className="tile-grid">
        {LINKS.map((l, i) => {
          const wide = i === LINKS.length - 1 && LINKS.length % 2 === 1;
          return (
            <li key={l.href} className={wide ? "col-span-2" : ""}>
              <Link href={l.href} className={`tile h-full ${wide ? "min-h-0 flex-row items-center justify-start gap-3" : ""}`}>
                <span
                  className="icon-tile h-11 w-11 text-white"
                  style={{ background: `linear-gradient(135deg, ${l.color}, color-mix(in srgb, ${l.color} 65%, #000))` }}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d={l.icon} />
                  </svg>
                </span>
                <span className="font-semibold leading-tight">{l.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
