import { Package, ShieldCheck, AlertTriangle, Sparkles, Truck, Building2, BarChart3 } from "lucide-react";
import { Badge } from "./ui";
import { SINGLE_BOX_ID } from "./data";
import type { SimulationState } from "./types";

export function ImpactAnalyticsPanel({ state }: { state: SimulationState }) {
  const singleBox = state.stations[SINGLE_BOX_ID] ?? Object.values(state.stations)[0];
  const destinations = Object.values(state.destinations);

  const expiredCount = singleBox?.compartments.A.depositedCount ?? 0;
  const unusedNewCount = singleBox?.compartments.B.depositedCount ?? 0;
  const looseCount = singleBox?.compartments.C.depositedCount ?? 0;

  const binFillData = singleBox
    ? [
        {
          name: "Expired (→ Recycling)",
          fill: Math.round((singleBox.compartments.A.fillCount / singleBox.compartments.A.capacity) * 100),
        },
        {
          name: "Unused & New (→ NGO)",
          fill: Math.round((singleBox.compartments.B.fillCount / singleBox.compartments.B.capacity) * 100),
        },
        {
          name: "Loose (→ Recycling)",
          fill: Math.round((singleBox.compartments.C.fillCount / singleBox.compartments.C.capacity) * 100),
        },
      ]
    : [];

  const maxDaily = Math.max(1, ...state.weeklyActivity.flatMap((day) => [day.expired, day.unusedNew, day.loose]));
  const kpis = [
    {
      label: "Total Simulated Drops",
      value: state.totalDeposited,
      note: "All drops into single physical box",
      icon: Package,
      tone: "sage",
    },
    {
      label: "Expired → Recycling",
      value: expiredCount,
      note: `${state.destinations["dest-recycling-expired"]?.itemsDelivered ?? 0} delivered (Sim)`,
      icon: AlertTriangle,
      tone: "peach",
    },
    {
      label: "Unused & New → NGO",
      value: unusedNewCount,
      note: `${state.destinations["dest-ngo-takeback"]?.itemsDelivered ?? 0} sent to NGO (Sim)`,
      icon: ShieldCheck,
      tone: "sage",
    },
    {
      label: "Loose → Recycling",
      value: looseCount,
      note: `${state.destinations["dest-recycling-loose"]?.itemsDelivered ?? 0} delivered (Sim)`,
      icon: Sparkles,
      tone: "yellow",
    },
    {
      label: "Items Collected by Van",
      value: state.totalCollected,
      note: `${state.completedTrips} completed collection trips`,
      icon: Truck,
      tone: "sage",
    },
  ];

  return (
    <div className="form-stack">
      <h2 className="text-xl">Demo impact</h2>

      <div className="impact-kpi-grid">
        {kpis.map((k) => (
          <div key={k.label} className="panel impact-kpi-card">
            <div className="impact-kpi-top">
              <span className={`stat-icon ${k.tone}`}>
                <k.icon size={20} />
              </span>
            </div>
            <div className="impact-kpi-value">{k.value}</div>
            <strong>{k.label}</strong>
            <small>{k.note}</small>
          </div>
        ))}
      </div>

      <div className="sim-two-col">
        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>Weekly drop-offs</h2>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {state.weeklyActivity.map((day) => (
              <div key={day.day} className="min-w-0 text-center">
                <div
                  className="flex h-32 items-end justify-center gap-0.5 border-b border-slate-200"
                  aria-label={`${day.day}. Expired ${day.expired}. Intact ${day.unusedNew}. Loose ${day.loose}.`}
                  title={`Expired ${day.expired}, intact ${day.unusedNew}, loose ${day.loose}`}
                >
                  {[day.expired, day.unusedNew, day.loose].map((value, index) => (
                    <span
                      key={index}
                      aria-hidden="true"
                      className={`w-2 rounded-t ${["bg-rose-500", "bg-emerald-600", "bg-amber-500"][index]}`}
                      style={{ height: `${(100 * value) / maxDaily}%` }}
                    />
                  ))}
                </div>
                <span className="text-xs text-slate-600">{day.day}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-600">Red · Expired &nbsp; Green · Intact &nbsp; Amber · Loose</p>
        </section>

        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>Fill by chute</h2>
            </div>
            <BarChart3 size={18} className="muted" />
          </div>
          <div className="space-y-4">
            {binFillData.map((bin) => (
              <div key={bin.name}>
                <p className="flex justify-between gap-2 text-sm">
                  <span>{bin.name}</span>
                  <strong>{bin.fill}%</strong>
                </p>
                <progress
                  className="mt-1 block w-full accent-emerald-700"
                  max={100}
                  value={bin.fill}
                  aria-label={bin.name}
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      <details className="sim-advanced">
        <summary>Deliveries by destination</summary>
        <div className="panel-title">
          <div>
            <h2>Proposed destination partners</h2>
          </div>
          <Building2 size={18} className="muted" />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Destination</th>
                <th>Category</th>
                <th>Verification Status</th>
                <th>Status</th>
                <th>Delivered (Simulated)</th>
              </tr>
            </thead>
            <tbody>
              {destinations.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.name}</strong>
                    <small>{d.address}</small>
                  </td>
                  <td>{d.categoryLabel}</td>
                  <td>
                    <Badge tone="amber">{d.verificationStatus}</Badge>
                  </td>
                  <td>{d.collectionStatus}</td>
                  <td>
                    <strong>{d.itemsDelivered} items (Simulated)</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
