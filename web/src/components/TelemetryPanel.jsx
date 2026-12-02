import React from 'react';

export default function TelemetryPanel({
  bot,
  shelves,
  selectedShelfId,
  onChangeShelf,
  dropZone,
  onChangeDropZone,
  priority,
  onChangePriority,
  onDispatch,
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Sensor Telemetry &amp; Dispatch</h2>
        <small>[{bot.r}, {bot.c}]</small>
      </div>

      <div className="telemetry-grid">
        <div className="tele-card">
          <small>Battery</small>
          <strong>{bot.battery.toFixed(1)}%</strong>
          <span>Heading {bot.heading}°</span>
        </div>
        <div className="tele-card">
          <small>Ultrasonic</small>
          <strong>{bot.ultrasonic} cm</strong>
          <span>{bot.ultrasonic < 25 ? 'Obstacle Close' : 'Clearance OK'}</span>
        </div>
        <div className="tele-card">
          <small>IR &amp; Temp</small>
          <strong>{bot.ir}</strong>
          <span>Driver {bot.temp}°C</span>
        </div>
        <div className="tele-card">
          <small>RFID Tag</small>
          <strong>{bot.rfid}</strong>
          <span>Speed {bot.speed.toFixed(2)} m/s</span>
        </div>
      </div>

      <div className="dispatch-form">
        <div className="dispatch-selects">
          <select value={selectedShelfId} onChange={(e) => onChangeShelf(e.target.value)}>
            {shelves.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} • {s.name}
              </option>
            ))}
          </select>
          <select value={dropZone} onChange={(e) => onChangeDropZone(e.target.value)}>
            <option value="SHIP">Shipping</option>
            <option value="RECV">Receiving</option>
            <option value="CHRG">Charging</option>
          </select>
          <select value={priority} onChange={(e) => onChangePriority(e.target.value)}>
            <option value="Normal">Normal</option>
            <option value="High">High</option>
          </select>
        </div>
        <button className="btn-primary" onClick={onDispatch}>
          Dispatch {bot.id}
        </button>
      </div>
    </section>
  );
}