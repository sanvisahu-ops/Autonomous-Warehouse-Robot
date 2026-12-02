import React from 'react';
import { COLS, ROWS, ZONES } from '../simulation/robotSim';

export default function WarehouseMap({
  robots,
  selectedRobotId,
  shelves,
  selectedShelfId,
  onSelectShelf,
  obstacles,
  obstacleMode,
  onToggleObstacleMode,
  onToggleObstacleCell,
  routeSet,
}) {
  const activeBot = robots[selectedRobotId];
  const activeShelf = shelves.find((s) => s.id === selectedShelfId) || shelves[0];

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Warehouse Floor Map &amp; Aisles</h2>
          <small>
            {activeBot.id} [{activeBot.r}, {activeBot.c}] • {activeBot.status} • {activeBot.speed.toFixed(2)} m/s
          </small>
        </div>
        <button
          className={obstacleMode ? 'btn-ghost active' : 'btn-ghost'}
          onClick={onToggleObstacleMode}
        >
          {obstacleMode ? 'Obstacle Mode: ON' : '+/- Obstacles'}
        </button>
      </div>

      <div className="map-viewport">
        <div
          className="grid-cells"
          style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}
        >
          {Array.from({ length: ROWS }).map((_, r) =>
            Array.from({ length: COLS }).map((__, c) => {
              const key = `${r},${c}`;
              const shelf = shelves.find((s) => s.r === r && s.c === c);
              const zone = Object.values(ZONES).find((z) => z.r === r && z.c === c);
              const bot = Object.values(robots).find((b) => b.r === r && b.c === c);
              const isObs = obstacles.includes(key);
              const isRoute = routeSet.has(key);

              let cls = 'cell';
              let label = '';
              if (shelf) {
                cls += ' rack';
                if (shelf.id === activeShelf.id) cls += ' selected';
                label = shelf.id;
              } else if (zone) {
                cls += ` zone-${zone.type}`;
                label = zone.label;
              } else if (isObs) {
                cls += ' obs';
                label = '■';
              } else if (isRoute) {
                cls += ' route';
                label = '•';
              }

              return (
                <div
                  key={key}
                  className={cls}
                  title={`[${r}, ${c}]`}
                  onClick={() => {
                    if (shelf) onSelectShelf(shelf.id);
                    else onToggleObstacleCell(r, c);
                  }}
                >
                  {bot ? (
                    <span
                      className={`rover-pin ${bot.id === selectedRobotId ? 'primary' : 'secondary'}`}
                      style={{ transform: `rotate(${bot.heading}deg)` }}
                    >
                      ▲
                    </span>
                  ) : (
                    label
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="map-foot">
        <div className="legend-row">
          <span><i className="chip-dot rack" /> Rack</span>
          <span><i className="chip-dot zone" /> RECV / CHRG / SHIP</span>
          <span><i className="chip-dot route" /> Route</span>
          <span><i className="chip-dot obs" /> Obstacle</span>
        </div>
        <div>
          Rack <strong>{activeShelf.id}</strong> ({activeShelf.stock}/{activeShelf.max}) •{' '}
          <strong>{activeShelf.rfid}</strong>
        </div>
      </div>
    </section>
  );
}