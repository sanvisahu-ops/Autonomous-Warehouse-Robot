import React, { useState } from 'react';

export default function ControlPanel({
  activeRobotId,
  shelves,
  zones,
  onAssignTask,
  onManualMove,
  onEmergencyStop,
  onReset,
}) {
  const [source, setSource] = useState('A1');
  const [destination, setDestination] = useState('SHIP');
  const [priority, setPriority] = useState('NORMAL');

  const handleDispatch = (e) => {
    e.preventDefault();
    onAssignTask(source, destination, priority);
  };

  return (
    <div className="card control-card">
      <div className="card-header">
        <div>
          <h3>Command & Mission Dispatch</h3>
          <span className="subtext">Target Unit: {activeRobotId} • MQTT Two-Way</span>
        </div>
      </div>

      <form onSubmit={handleDispatch} className="task-form">
        <div className="form-row-3">
          <div>
            <label>Pickup</label>
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              {shelves.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} • {s.item}
                </option>
              ))}
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Drop</label>
            <select value={destination} onChange={(e) => setDestination(e.target.value)}>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
              {shelves.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} • {s.item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>

        <button type="submit" className="btn-primary">
          Dispatch Mission to {activeRobotId}
        </button>
      </form>

      <div className="manual-section">
        <label>Manual Teleoperation ({activeRobotId})</label>
        <div className="dpad">
          <div />
          <button type="button" onClick={() => onManualMove(-1, 0)}>▲</button>
          <div />
          <button type="button" onClick={() => onManualMove(0, -1)}>◀</button>
          <button type="button" onClick={() => onManualMove(1, 0)}>▼</button>
          <button type="button" onClick={() => onManualMove(0, 1)}>▶</button>
        </div>
      </div>

      <div className="safety-actions">
        <button type="button" className="btn-estop" onClick={onEmergencyStop}>
          EMERGENCY STOP
        </button>
        <button type="button" className="btn-secondary" onClick={onReset}>
          Return to Charger
        </button>
      </div>
    </div>
  );
}