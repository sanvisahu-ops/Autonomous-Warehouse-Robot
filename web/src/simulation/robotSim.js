export const WAREHOUSE_GRID = {
  rows: 10,
  cols: 14,
  zones: [
    { id: 'RECV', label: 'Receiving Dock', r: 1, c: 1, type: 'dock', color: '#3b82f6' },
    { id: 'SHIP', label: 'Shipping Bay', r: 8, c: 12, type: 'dock', color: '#10b981' },
    { id: 'CHRG', label: 'Charging Station', r: 8, c: 1, type: 'charger', color: '#f59e0b' },
  ],
  shelves: [
    { id: 'A1', r: 2, c: 4, item: 'ESP32 DevKits', sku: 'SKU-101', stock: 42, capacity: 50, rfid: 'RF-9901' },
    { id: 'A2', r: 2, c: 6, item: 'Ultrasonic Sensors', sku: 'SKU-102', stock: 11, capacity: 50, rfid: 'RF-9902' },
    { id: 'A3', r: 2, c: 8, item: 'L298N Motor Drivers', sku: 'SKU-103', stock: 35, capacity: 50, rfid: 'RF-9903' },
    { id: 'B1', r: 5, c: 4, item: 'LiPo 11.1V Packs', sku: 'SKU-201', stock: 8, capacity: 30, rfid: 'RF-9904' },
    { id: 'B2', r: 5, c: 6, item: 'RFID RC522 Modules', sku: 'SKU-202', stock: 27, capacity: 40, rfid: 'RF-9905' },
    { id: 'B3', r: 5, c: 8, item: 'NEMA 17 Steppers', sku: 'SKU-203', stock: 19, capacity: 30, rfid: 'RF-9906' },
  ],
  initialObstacles: [
    { r: 4, c: 10, label: 'Forklift Static', dynamic: false },
    { r: 6, c: 2, label: 'Pallet Stack', dynamic: false },
  ],
};

export const INITIAL_FLEET = [
  {
    id: 'AMR-01',
    name: 'Atlas Carrier 01',
    r: 8,
    c: 1,
    heading: 0, // deg: 0=Right, 90=Down, 180=Left, 270=Up
    status: 'IDLE',
    battery: 94.0,
    ultrasonic: 118,
    irLine: 'CENTER [0110]',
    rfidTag: 'RF-CHRG-00',
    temp: 31.4,
    speed: 0.0,
    payload: 'Empty',
    history: [115, 110, 118, 120, 116, 118],
  },
  {
    id: 'AMR-02',
    name: 'Titan Hauler 02',
    r: 1,
    c: 2,
    heading: 90,
    status: 'IDLE',
    battery: 88.5,
    ultrasonic: 132,
    irLine: 'CENTER [0110]',
    rfidTag: 'RF-RECV-01',
    temp: 32.1,
    speed: 0.0,
    payload: 'Empty',
    history: [128, 134, 130, 125, 132, 132],
  },
];

export function computeHeading(from, to) {
  if (!from || !to) return 0;
  const dr = to.r - from.r;
  const dc = to.c - from.c;
  if (Math.abs(dc) >= Math.abs(dr)) {
    return dc >= 0 ? 0 : 180;
  }
  return dr >= 0 ? 90 : 270;
}

// A* Pathfinding with Manhattan heuristic
export function findPath(start, goal, shelves, obstacles, rows = 10, cols = 14) {
  if (!start || !goal) return [];
  const blocked = new Set();
  shelves.forEach((s) => blocked.add(`${s.r},${s.c}`));
  obstacles.forEach((o) => blocked.add(`${o.r},${o.c}`));

  let target = { r: goal.r, c: goal.c };
  if (blocked.has(`${target.r},${target.c}`)) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = target.r + dr;
      const nc = target.c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !blocked.has(`${nr},${nc}`)) {
        target = { r: nr, c: nc };
        break;
      }
    }
  }

  const startKey = `${start.r},${start.c}`;
  const goalKey = `${target.r},${target.c}`;
  if (startKey === goalKey) return [];

  const open = [{ r: start.r, c: start.c, g: 0, f: Math.abs(target.r - start.r) + Math.abs(target.c - start.c) }];
  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);
  const closed = new Set();

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift();
    const currKey = `${current.r},${current.c}`;

    if (currKey === goalKey) {
      const path = [];
      let stepKey = currKey;
      while (cameFrom.has(stepKey)) {
        const [r, c] = stepKey.split(',').map(Number);
        path.unshift({ r, c });
        stepKey = cameFrom.get(stepKey);
      }
      return path;
    }

    closed.add(currKey);

    for (const [dr, dc] of dirs) {
      const nr = current.r + dr;
      const nc = current.c + dc;
      const nKey = `${nr},${nc}`;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (blocked.has(nKey) || closed.has(nKey)) continue;

      const tentativeG = (gScore.get(currKey) ?? Infinity) + 1;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, currKey);
        gScore.set(nKey, tentativeG);
        const h = Math.abs(target.r - nr) + Math.abs(target.c - nc);
        const existing = open.find((n) => n.r === nr && n.c === nc);
        if (existing) {
          existing.g = tentativeG;
          existing.f = tentativeG + h;
        } else {
          open.push({ r: nr, c: nc, g: tentativeG, f: tentativeG + h });
        }
      }
    }
  }

  return [];
}