import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = { title: "More" };

const LINKS = [
  { href: "/cycles", label: "Cycles", hint: "Every month's plan: edit amounts, close a month, start the next" },
  { href: "/allocate", label: "Allocate", hint: "Give money that came in a job" },
  { href: "/guide", label: "How Money Desk works", hint: "The two-minute guide, and answers to common questions" },
  { href: "/split", label: "Save & spend", hint: "How much of an amount to save, keep for bills and spend on yourself" },
  { href: "/recurring", label: "Recurring", hint: "Your regular bills and envelopes, copied into each new cycle" },
  { href: "/wishlist", label: "Wish list", hint: "Things you'd like to buy and what they cost" },
  { href: "/reserves", label: "Reserves", hint: "Named pots and their balances" },
  { href: "/todos", label: "To do", hint: "Money admin checklist" },
  { href: "/settings", label: "Settings", hint: "Notifications, cycle start day, backups, PIN, sign out" },
];

export default function MorePage() {
  return (
    <div>
      <PageHeader title="More" />
      <ul className="space-y-3">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="card block hover:border-accent">
              <p className="font-semibold">{l.label}</p>
              <p className="text-sm text-muted">{l.hint}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
