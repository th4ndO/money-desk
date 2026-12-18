"use client";

import { CATEGORIES, GROUP_LABEL, categoryByKey, categoryForEntry, type CategoryGroup } from "@/lib/categories";

const GROUPS: CategoryGroup[] = ["need", "want", "business"];

/**
 * Where the money went. Left on "Auto", the category follows the note and
 * envelope as you type (Checkers → Groceries) and is worked out again when
 * read, so better matching later improves old entries too. Picking one fixes it.
 */
export function CategorySelect({
  id,
  value,
  onChange,
  note,
  envelope,
  className = "",
}: {
  id: string;
  value: string;
  onChange: (key: string) => void;
  note: string;
  envelope?: { name: string; category: string | null } | null;
  className?: string;
}) {
  const auto = categoryByKey(categoryForEntry({ note }, envelope))!;
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={id} className="label">Category</label>
      <select id={id} name="category" className="input select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Auto: {auto.label}</option>
        {GROUPS.map((g) => (
          <optgroup key={g} label={GROUP_LABEL[g]}>
            {CATEGORIES.filter((c) => c.group === g).map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
