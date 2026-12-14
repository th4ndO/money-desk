import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = { title: "More" };

// Each link gets its own colour so the list is quick to scan.
const LINKS = [
  { href: "/cycles", label: "Cycles", hint: "Every month's plan: edit amounts, close a month, start the next", color: "#6366f1", icon: "M4 6.5h16M4 6.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6.5M4 6.5 5.5 4h13L20 6.5M8 11h3m-3 4h6" },
  { href: "/allocate", label: "Allocate", hint: "Give money that came in a job", color: "#0ea5e9", icon: "M12 4v16M4 12h16M7 7l10 10M17 7 7 17" },
  { href: "/split", label: "Save & spend", hint: "How much of an amount to save, keep for bills and spend on yourself", color: "#10b981", icon: "M12 3v18M17 6.5c-.8-1.4-2.6-2.5-5-2.5-3 0-5 1.5-5 3.7 0 5 10 2.6 10 7.6 0 2.2-2 3.7-5 3.7-2.6 0-4.5-1.2-5.2-2.8" },
  { href: "/guide", label: "How Money Desk works", hint: "The two-minute guide, and answers to common questions", color: "#f59e0b", icon: "M12 17.5v.01M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8v.5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" },
  { href: "/recurring", label: "Recurring", hint: "Your regular bills and envelopes, copied into each new cycle", color: "#8b5cf6", icon: "M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" },
  { href: "/reserves", label: "Reserves", hint: "Named pots and their balances", color: "#14b8a6", icon: "M5 10h14v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM3.5 6.5h17V10h-17zM12 6.5V20M12 6.5C10 3 7 3.5 7 5.3c0 1.2 2.2 1.2 5 1.2zm0 0c2-3.5 5-3 5-1.2 0 1.2-2.2 1.2-5 1.2z" },
  { href: "/wishlist", label: "Wish list", hint: "Things you'd like to buy and what they cost", color: "#ec4899", icon: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" },
  { href: "/todos", label: "To do", hint: "Money admin checklist", color: "#f97316", icon: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" },
  { href: "/settings", label: "Settings", hint: "Notifications, cycle start day, backups, PIN, sign out", color: "#64748b", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" },
];

export default function MorePage() {
  return (
    <div>
      <PageHeader title="More" />
      <ul className="space-y-3">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="card flex items-center gap-3 hover:border-accent">
              <span
                className="flex h-11 w-11 flex-none items-center justify-center rounded-xl text-white"
                style={{ background: `linear-gradient(135deg, ${l.color}, color-mix(in srgb, ${l.color} 70%, #000))` }}
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d={l.icon} />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{l.label}</span>
                <span className="block text-sm text-muted">{l.hint}</span>
              </span>
              <span aria-hidden="true" className="text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
