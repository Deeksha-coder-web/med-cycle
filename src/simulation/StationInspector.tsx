import { AlertTriangle, Clock, QrCode, CheckCircle2, PackagePlus, ArrowRight } from 'lucide-react';
import { Badge, Button } from './ui';
import { getStationFillStats } from './data';
import type { CollectionStation, CompartmentId } from './types';

function MiniQrSvg({ value }: { value: string }) {
  let seed = 0;
  for (let i = 0; i < value.length; i++) seed = (seed * 31 + value.charCodeAt(i)) % 9973;
  const cells: boolean[] = [];
  for (let i = 0; i < 49; i++) {
    seed = (seed * 73 + 19) % 9973;
    cells.push(seed % 2 === 0);
  }
  return (
    <svg viewBox="0 0 70 70" className="mini-qr-svg" role="img" aria-label={`Simulated QR code for ${value}`}>
      <rect width="70" height="70" rx="6" fill="#fffef9" stroke="#d5dec5" strokeWidth="2" />
      {cells.map((on, idx) => {
        const r = Math.floor(idx / 7);
        const c = idx % 7;
        const corner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
        return on || corner ? (
          <rect key={idx} x={7 + c * 8} y={7 + r * 8} width="6.5" height="6.5" rx="1.2" fill="#254c3c" />
        ) : null;
      })}
    </svg>
  );
}

export function StationInspector({
  station,
  thresholdPct,
  onQuickDeposit,
  onTriggerAlert,
  onStartPickup,
}: {
  station: CollectionStation;
  thresholdPct: number;
  onQuickDeposit: (stationId: string, compId: CompartmentId) => void;
  onTriggerAlert: (stationId: string) => void;
  onStartPickup: (stationId: string) => void;
}) {
  const stats = getStationFillStats(station, thresholdPct);

  return (
    <aside className="panel station-inspector" aria-label="Single physical collection box details">
      <div className="station-inspector-head">
        <div>
          <div className="eyebrow">SINGLE PHYSICAL BOX · SIMULATED</div>
          <h3>
            {station.id} — {station.name}
          </h3>
          <p className="muted">{station.locationName}</p>
        </div>
        <Badge tone={stats.needsPickup ? 'red' : station.status === 'Serviced' ? '' : 'amber'}>
          {station.status}
        </Badge>
      </div>

      <div className="station-meta-grid">
        <div>
          <span>Box fill</span>
          <strong>{stats.overallPct}%</strong>
        </div>
        <div>
          <span>Items inside</span>
          <strong>
            {stats.totalFill} / {stats.totalCapacity}
          </strong>
        </div>
        <div>
          <span>Last pickup</span>
          <strong>
            <Clock size={12} style={{ display: 'inline', marginRight: 4 }} />
            {station.lastCollectionTime}
          </strong>
        </div>
      </div>

      {stats.needsPickup && (
        <div className="station-alert-banner" role="alert">
          <AlertTriangle size={16} />
          <div>
            <strong>Pickup Ready ({stats.maxCompPct}%)</strong>
            <p>Threshold reached. Dispatch collector van to take bins to NGO &amp; Recycling Centers.</p>
          </div>
          <Button size="sm" onClick={() => onStartPickup(station.id)}>
            Collect
          </Button>
        </div>
      )}

      <div className="compartment-list">
        {(['A', 'B', 'C'] as CompartmentId[]).map((cid) => {
          const comp = station.compartments[cid];
          const pct = Math.min(100, Math.round((comp.fillCount / comp.capacity) * 100));
          const isAlert = pct >= thresholdPct;
          return (
            <div key={cid} className={`compartment-card ${isAlert ? 'alert' : ''}`}>
              <div className="compartment-card-top">
                <div>
                  <span className="comp-pill" style={{ background: comp.bgColor, color: comp.color }}>
                    {comp.shortLabel}
                  </span>
                  <p className="comp-desc">
                    <strong>{comp.label}</strong>
                    <br />
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <ArrowRight size={12} /> {comp.destinationLabel}
                    </span>
                  </p>
                </div>
                <MiniQrSvg value={comp.qrCode} />
              </div>

              <div className="comp-meter-row">
                <div className="comp-meter-track" aria-label={`${comp.shortLabel} fill ${pct}%`}>
                  <div className="comp-meter-fill" style={{ width: `${pct}%`, background: comp.color }} />
                </div>
                <span className="comp-pct">{pct}%</span>
              </div>

              <div className="comp-stats-row">
                <span>
                  Inside: <strong>{comp.fillCount}</strong> / {comp.capacity}
                </span>
                <span>
                  Dropped: <strong>{comp.depositedCount}</strong>
                </span>
                <span className="comp-qr-label">
                  <QrCode size={12} /> {comp.code}
                </span>
              </div>

              <div className="comp-actions">
                <Badge tone={isAlert ? 'red' : ''}>
                  {comp.status === 'full'
                    ? 'Bin Full'
                    : comp.status === 'threshold-alert'
                      ? 'Ready for Pickup'
                      : 'Accepting Drops'}
                </Badge>
                <Button size="sm" variant="secondary" onClick={() => onQuickDeposit(station.id, cid)}>
                  <PackagePlus size={14} /> +1 Drop ({comp.shortLabel})
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="station-footer-actions">
        <Button size="sm" variant="secondary" onClick={() => onTriggerAlert(station.id)}>
          <AlertTriangle size={14} /> Quick Fill Box
        </Button>
        <Button size="sm" onClick={() => onStartPickup(station.id)}>
          <CheckCircle2 size={14} /> Collect &amp; Route Out
        </Button>
      </div>
    </aside>
  );
}
