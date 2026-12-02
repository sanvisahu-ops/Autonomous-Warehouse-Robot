import React from 'react';

export default function InventoryPanel({ shelves, onRestock, onExportCsv, logs }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Rack Inventory &amp; Event Log</h2>
        <button className="btn-ghost" onClick={onExportCsv}>
          Export CSV
        </button>
      </div>

      <div className="rack-strip">
        {shelves.map((s) => {
          const pct = Math.round((s.stock / s.max) * 100);
          const low = pct <= 30;
          return (
            <div key={s.id} className={`rack-box ${low ? 'low' : ''}`}>
              <div className="rack-box-top">
                <strong>{s.id}</strong>
                <span>{pct}%</span>
              </div>
              <div className="rack-meter">
                <i style={{ width: `${pct}%` }} />
              </div>
              <div className="rack-box-foot">
                <span>{s.stock}/{s.max}</span>
                <button onClick={() => onRestock(s.id)}>Refill</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="log-box">
        {logs.map((entry, idx) => (
          <div key={idx}>{entry}</div>
        ))}
      </div>
    </section>
  );
}