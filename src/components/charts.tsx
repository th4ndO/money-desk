"use client";

import { useState } from "react";
import { GROUP_COLOR, GROUP_LABEL } from "@/lib/categories";
import { formatZAR } from "@/lib/money";

/**
 * Small hand-made charts. One colour per group (needs, wants, savings,
 * business), always the same; text stays in text colours; every chart has
 * a tooltip on hover or tap and a plain table behind "Show as table".
 */

type Group = keyof typeof GROUP_COLOR;
const pct = (x: number, of: number) =>
  of > 0 ? Math.round((x / of) * 100) : 0;

export function Legend({ groups }: { groups: Group[] }) {
  return (
    <ul className="legend" aria-label="Colours">
      {groups.map((g) => (
        <li key={g}>
          <span
            aria-hidden
            className="legend-swatch"
            style={{ background: GROUP_COLOR[g] }}
          />
          {GROUP_LABEL[g]}
        </li>
      ))}
    </ul>
  );
}

function TableToggle({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="chart-table">
      <summary>Show as table</summary>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={i > 0 ? "text-right" : ""}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="money text-right">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/* Where it went ------------------------------------------------------------ */

export interface CategoryRow {
  key: string;
  label: string;
  group: Group;
  icon: string;
  cents: number;
}

/** Horizontal bars, biggest first, coloured by group. */
export function CategoryBars({
  rows,
  caption,
}: {
  rows: CategoryRow[];
  caption: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const total = rows.reduce((t, r) => t + r.cents, 0);
  const max = Math.max(1, ...rows.map((r) => r.cents));
  const groups = (["need", "want", "business"] as Group[]).filter((g) =>
    rows.some((r) => r.group === g),
  );
  return (
    <div>
      {groups.length > 1 && <Legend groups={groups} />}
      <ul className="cat-bars" onPointerLeave={() => setActive(null)}>
        {rows.map((r, i) => (
          <li
            key={r.key}
            tabIndex={0}
            className="cat-bar"
            data-active={active === r.key || undefined}
            onPointerEnter={() => setActive(r.key)}
            onFocus={() => setActive(r.key)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(active === r.key ? null : r.key)}
            aria-label={`${r.label}: ${formatZAR(r.cents)}, ${pct(r.cents, total)}%, ${GROUP_LABEL[r.group]}`}
          >
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden
                  className="h-4 w-4 flex-none text-muted"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={r.icon} />
                </svg>
                <span className="truncate font-medium">{r.label}</span>
              </span>
              <span className="money flex-none font-semibold">
                {formatZAR(r.cents)}
              </span>
            </div>
            <div className="cat-track" aria-hidden>
              <span
                style={{
                  width: `${Math.max(1.5, (r.cents / max) * 100)}%`,
                  background: GROUP_COLOR[r.group],
                  animationDelay: `${i * 0.05}s`,
                }}
              />
            </div>
            {active === r.key && (
              <div role="tooltip" className="chart-tip">
                {pct(r.cents, total)}% of spending · {GROUP_LABEL[r.group]}
              </div>
            )}
          </li>
        ))}
      </ul>
      <TableToggle
        caption={caption}
        head={["Category", "Amount", "Share"]}
        rows={rows.map((r) => [
          r.label,
          formatZAR(r.cents),
          `${pct(r.cents, total)}%`,
        ])}
      />
    </div>
  );
}

/* 50/30/20 ------------------------------------------------------------------ */

/** One bar split into needs, wants and savings, with the guide's lines at 50% and 80%. */
export function GuideBar({
  needs,
  wants,
  savings,
  caption,
}: {
  needs: number;
  wants: number;
  savings: number;
  caption: string;
}) {
  const [active, setActive] = useState<Group | null>(null);
  const total = needs + wants + savings;
  const parts: { g: Group; cents: number; guide: number }[] = [
    { g: "need", cents: needs, guide: 50 },
    { g: "want", cents: wants, guide: 30 },
    { g: "save", cents: savings, guide: 20 },
  ];
  return (
    <div>
      <div className="guide-bar" onPointerLeave={() => setActive(null)}>
        <div
          className="guide-track"
          role="img"
          aria-label={parts
            .map((p) => `${GROUP_LABEL[p.g]} ${pct(p.cents, total)}%`)
            .join(", ")}
        >
          {parts.map((p, i) =>
            p.cents > 0 ? (
              <span
                key={p.g}
                className="guide-seg"
                style={{
                  flexGrow: p.cents,
                  background: GROUP_COLOR[p.g],
                  animationDelay: `${i * 0.12}s`,
                }}
                onPointerEnter={() => setActive(p.g)}
                onClick={() => setActive(active === p.g ? null : p.g)}
              />
            ) : null,
          )}
        </div>
        <span className="guide-mark" style={{ left: "50%" }} aria-hidden />
        <span className="guide-mark" style={{ left: "80%" }} aria-hidden />
        {active && (
          <div role="tooltip" className="chart-tip">
            {GROUP_LABEL[active]}:{" "}
            {formatZAR(parts.find((p) => p.g === active)!.cents)}
          </div>
        )}
      </div>
      <ul className="guide-labels">
        {parts.map((p) => {
          const share = pct(p.cents, total);
          const off =
            p.g === "save"
              ? share < p.guide
              : p.g === "want"
                ? share > p.guide
                : false;
          return (
            <li key={p.g}>
              <span className="flex items-center gap-1.5 text-sm text-muted">
                <span
                  aria-hidden
                  className="legend-swatch"
                  style={{ background: GROUP_COLOR[p.g] }}
                />
                {GROUP_LABEL[p.g]}
              </span>
              <span className="text-xl font-bold">{share}%</span>
              <span
                className={`text-xs ${off ? "font-semibold text-warn" : "text-muted"}`}
              >
                {p.g === "need"
                  ? "about"
                  : p.g === "want"
                    ? "at most"
                    : "at least"}{" "}
                {p.guide}%
              </span>
            </li>
          );
        })}
      </ul>
      <TableToggle
        caption={caption}
        head={["Group", "Amount", "Share", "Guide"]}
        rows={parts.map((p) => [
          GROUP_LABEL[p.g],
          formatZAR(p.cents),
          `${pct(p.cents, total)}%`,
          `${p.guide}%`,
        ])}
      />
    </div>
  );
}

/* Spending per cycle ---------------------------------------------------------- */

export interface CycleColumn {
  name: string;
  short: string;
  need: number;
  want: number;
  business: number;
  current: boolean;
}

const niceMax = (v: number) => {
  if (v <= 0) return 100_00;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
};
const short = (cents: number) =>
  cents >= 100_000_00
    ? `R${Math.round(cents / 100_000_00)}m`
    : cents >= 1000_00
      ? `R${Math.round(cents / 1000_00)}k`
      : formatZAR(cents);

/** Stacked columns, one per cycle; the cycle you're in is marked "so far". */
export function CycleColumns({
  cycles,
  caption,
}: {
  cycles: CycleColumn[];
  caption: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const groups: Group[] = ["need", "want", "business"];
  const max = niceMax(
    Math.max(...cycles.map((c) => c.need + c.want + c.business)),
  );
  const H = 140;
  return (
    <div>
      <Legend
        groups={groups.filter((g) => cycles.some((c) => c[g as "need"] > 0))}
      />
      <div className="cols" onPointerLeave={() => setActive(null)}>
        <div className="cols-plot" style={{ height: H }}>
          <div className="cols-grid" aria-hidden>
            {[1, 0.5, 0].map((f) => (
              <span key={f} style={{ bottom: `${f * H}px` }}>
                <em>{short(max * f)}</em>
              </span>
            ))}
          </div>
          <ol className="cols-bars" style={{ height: H }}>
            {cycles.map((c, i) => {
              const total = c.need + c.want + c.business;
              return (
                <li
                  key={c.name}
                  tabIndex={0}
                  aria-label={`${c.name}${c.current ? " so far" : ""}: ${formatZAR(total)} (needs ${formatZAR(c.need)}, wants ${formatZAR(c.want)}, business ${formatZAR(c.business)})`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(active === i ? null : i)}
                  data-active={active === i || undefined}
                >
                  <div
                    className="col-stack"
                    style={{
                      height: `${(total / max) * H}px`,
                      animationDelay: `${i * 0.07}s`,
                    }}
                  >
                    {groups.map((g) => {
                      const v = c[g as "need"];
                      return v > 0 ? (
                        <span
                          key={g}
                          style={{ flexGrow: v, background: GROUP_COLOR[g] }}
                        />
                      ) : null;
                    })}
                  </div>
                  {active === i && (
                    <div role="tooltip" className="chart-tip chart-tip-col">
                      <strong>
                        {c.name}
                        {c.current ? " so far" : ""}
                      </strong>
                      <br />
                      {formatZAR(total)}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <ol className="cols-labels" aria-hidden>
          {cycles.map((c) => (
            <li
              key={c.name}
              className={c.current ? "font-semibold text-text" : ""}
            >
              {c.short}
              {c.current && (
                <span className="block text-[0.625rem] font-medium">
                  so far
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <TableToggle
        caption={caption}
        head={["Cycle", "Needs", "Wants", "Business", "Total"]}
        rows={cycles.map((c) => [
          `${c.name}${c.current ? " (so far)" : ""}`,
          formatZAR(c.need),
          formatZAR(c.want),
          formatZAR(c.business),
          formatZAR(c.need + c.want + c.business),
        ])}
      />
    </div>
  );
}

/* Savings growth ---------------------------------------------------------------- */

export interface GrowthPoint {
  name: string;
  short: string;
  saved: number;
  total: number;
}

/** Running total of money put away: a line that draws itself in. */
export function GrowthLine({
  points,
  caption,
}: {
  points: GrowthPoint[];
  caption: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const W = 320,
    H = 140,
    padX = 12,
    padTop = 14,
    padBottom = 6;
  const max = niceMax(Math.max(...points.map((p) => p.total)));
  const x = (i: number) =>
    points.length === 1
      ? W / 2
      : padX + (i * (W - 2 * padX)) / (points.length - 1);
  const y = (v: number) => padTop + (1 - v / max) * (H - padTop - padBottom);
  const line = points
    .map(
      (p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.total).toFixed(1)}`,
    )
    .join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - padBottom} L${x(0).toFixed(1)},${H - padBottom} Z`;
  const a = active !== null ? points[active] : null;
  return (
    <div>
      <div className="growth" onPointerLeave={() => setActive(null)}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label={`Money put away: ${points.map((p) => `${p.name} ${formatZAR(p.total)}`).join(", ")}`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            let best = 0;
            points.forEach((_, i) => {
              if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
            });
            setActive(best);
          }}
        >
          <defs>
            <linearGradient id="growth-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--viz-save)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--viz-save)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((f) => (
            <line
              key={f}
              x1="0"
              x2={W}
              y1={y(max * f)}
              y2={y(max * f)}
              className="grid-line"
            />
          ))}
          <path d={area} fill="url(#growth-fill)" className="growth-area" />
          <path
            d={line}
            pathLength={1}
            fill="none"
            stroke="var(--viz-save)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            className="growth-line"
          />
          {a && (
            <line
              x1={x(active!)}
              x2={x(active!)}
              y1={padTop - 6}
              y2={H - padBottom}
              className="crosshair"
            />
          )}
          {points.map((p, i) => (
            <circle
              key={p.name}
              cx={x(i)}
              cy={y(p.total)}
              r={active === i ? 5.5 : 4}
              fill="var(--viz-save)"
              stroke="var(--surface)"
              strokeWidth="2"
              className="growth-dot"
              style={{ animationDelay: `${0.6 + i * 0.08}s` }}
            />
          ))}
        </svg>
        {a && (
          <div
            role="tooltip"
            className="chart-tip"
            style={{
              left: `${Math.min(75, Math.max(25, (x(active!) / W) * 100))}%`,
            }}
          >
            <strong>{a.name}</strong>: {formatZAR(a.total)} in total
            <br />
            {a.saved > 0
              ? `+${formatZAR(a.saved)} this cycle`
              : "Nothing added"}
          </div>
        )}
        <div className="growth-axis" aria-hidden>
          <span>{short(max)}</span>
        </div>
      </div>
      <ol className="growth-labels" aria-hidden>
        {points.map((p) => (
          <li key={p.name}>{p.short}</li>
        ))}
      </ol>
      <TableToggle
        caption={caption}
        head={["Cycle", "Put away", "Running total"]}
        rows={points.map((p) => [
          p.name,
          formatZAR(p.saved),
          formatZAR(p.total),
        ])}
      />
    </div>
  );
}
