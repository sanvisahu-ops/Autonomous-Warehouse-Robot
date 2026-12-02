import React, { useEffect, useMemo, useRef, useState } from 'react';

const ROWS = 10;
const COLS = 14;
const LOW_BATTERY_THRESHOLD = 25;

const INITIAL_SHELVES = [
  { id: 'A1', name: 'ESP32 DevKits', sku: 'SKU-101', rfid: 'RF-9901', r: 2, c: 3, stock: 42, max: 50 },
  { id: 'A2', name: 'Ultrasonic Sensors', sku: 'SKU-102', rfid: 'RF-9902', r: 2, c: 6, stock: 28, max: 40 },
  { id: 'A3', name: 'Motor Drivers', sku: 'SKU-103', rfid: 'RF-9903', r: 2, c: 9, stock: 12, max: 40 },
  { id: 'B1', name: 'LiPo Battery Packs', sku: 'SKU-201', rfid: 'RF-9904', r: 5, c: 3, stock: 35, max: 50 },
  { id: 'B2', name: 'RFID RC522 Modules', sku: 'SKU-202', rfid: 'RF-9905', r: 5, c: 6, stock: 9, max: 35 },
  { id: 'B3', name: 'IR Sensor Arrays', sku: 'SKU-203', rfid: 'RF-9906', r: 5, c: 9, stock: 34, max: 35 },
];

const ZONES = {
  RECV: { id: 'RECV', label: 'RECV', r: 1, c: 1, type: 'recv' },
  CHRG: { id: 'CHRG', label: 'CHRG', r: 8, c: 1, type: 'chrg' },
  SHIP: { id: 'SHIP', label: 'SHIP', r: 8, c: 12, type: 'ship' },
};

const INITIAL_ROBOTS = {
  'AMR-01': {
    id: 'AMR-01',
    name: 'Atlas Carrier 01',
    r: 9,
    c: 1,
    heading: 0,
    status: 'IDLE',
    battery: 88.2,
    ultrasonic: 73,
    temp: 33.3,
    ir: 'CENTER [0110]',
    rfid: 'RF-9906',
    speed: 0.0,
    goal: null,
    autoCharging: false,
  },
  'AMR-02': {
    id: 'AMR-02',
    name: 'Atlas Carrier 02',
    r: 1,
    c: 2,
    heading: 90,
    status: 'IDLE',
    battery: 89.0,
    ultrasonic: 104,
    temp: 32.1,
    ir: 'CENTER [0110]',
    rfid: 'RF-RECV-01',
    speed: 0.0,
    goal: null,
    autoCharging: false,
  },
};

function findShortestPath(start, goal, blockedSet) {
  const key = (r, c) => `${r},${c}`;
  if (!start || !goal) return [];
  if (start.r === goal.r && start.c === goal.c) return [];

  const queue = [[start]];
  const visited = new Set([key(start.r, start.c)]);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (queue.length > 0) {
    const path = queue.shift();
    const curr = path[path.length - 1];

    for (const [dr, dc] of dirs) {
      const nr = curr.r + dr;
      const nc = curr.c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const k = key(nr, nc);
      if (visited.has(k)) continue;

      const isGoal = nr === goal.r && nc === goal.c;
      if (blockedSet.has(k) && !isGoal) continue;

      visited.add(k);
      const next = [...path, { r: nr, c: nc }];
      if (isGoal) return next.slice(1);
      queue.push(next);
    }
  }
  return [];
}

function getAdjacentWalkable(target, blockedSet) {
  const candidates = [
    { r: target.r + 1, c: target.c },
    { r: target.r - 1, c: target.c },
    { r: target.r, c: target.c + 1 },
    { r: target.r, c: target.c - 1 },
  ];
  for (const pt of candidates) {
    if (pt.r >= 0 && pt.r < ROWS && pt.c >= 0 && pt.c < COLS) {
      if (!blockedSet.has(`${pt.r},${pt.c}`)) return pt;
    }
  }
  return target;
}

function sortQueueByPriority(list) {
  const weight = { High: 0, Normal: 1 };
  return [...list].sort((a, b) => {
    if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
    if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
    return (weight[a.priority] ?? 1) - (weight[b.priority] ?? 1);
  });
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Render error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, color: '#fca5a5', background: '#060911', minHeight: '100vh' }}>
          <h2>Recovery</h2>
          <p>{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

function CommandCenter() {
  const [simSpeed, setSimSpeed] = useState('NORMAL');
  const [activeDrawer, setActiveDrawer] = useState(null);
  const [selectedRobotId, setSelectedRobotId] = useState('AMR-01');
  const [robots, setRobots] = useState(INITIAL_ROBOTS);
  const [shelves, setShelves] = useState(INITIAL_SHELVES);
  const [selectedShelfId, setSelectedShelfId] = useState('B3');
  const [dropZone, setDropZone] = useState('CHRG');
  const [priority, setPriority] = useState('Normal');
  const [obstacleMode, setObstacleMode] = useState(false);
  const [obstacles, setObstacles] = useState(['3,4', '4,4', '4,8', '7,4']);
  const [activeRoute, setActiveRoute] = useState([]);
  const [activeMissionMeta, setActiveMissionMeta] = useState(null);
  const [missions, setMissions] = useState([
    { id: 'M-201', bot: 'AMR-01', shelfId: 'A1', dropZone: 'SHIP', route: 'A1 → SHIP', priority: 'High', status: 'QUEUED' },
    { id: 'M-202', bot: 'AMR-02', shelfId: 'B2', dropZone: 'RECV', route: 'B2 → RECV', priority: 'Normal', status: 'QUEUED' },
  ]);
  const [logs, setLogs] = useState([
    'Warehouse command console active • Industrial floor twin online',
  ]);

  const stepTimerRef = useRef(null);

  const activeBot = robots[selectedRobotId] || robots['AMR-01'];
  const activeShelf = shelves.find((s) => s.id === selectedShelfId) || shelves[0];

  const blockedSet = useMemo(() => {
    const set = new Set(obstacles);
    shelves.forEach((s) => set.add(`${s.r},${s.c}`));
    Object.values(ZONES).forEach((z) => set.add(`${z.r},${z.c}`));
    return set;
  }, [obstacles, shelves]);

  const routeSet = useMemo(
    () => new Set(activeRoute.map((pt) => `${pt.r},${pt.c}`)),
    [activeRoute]
  );

  const appendLog = (msg) => {
    const time = new Date().toLocaleTimeString('en-GB');
    setLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, 39)]);
  };

  // Dynamic Obstacle Rerouting jab active route ke kisi tile par obstacle aaye ya hataya jaaye
  useEffect(() => {
    if (!activeMissionMeta || activeRoute.length === 0) return;

    const bot = robots[activeMissionMeta.bot];
    if (!bot) return;

    const goal = activeMissionMeta.goal || activeRoute[activeRoute.length - 1];
    const hitObstacle = activeRoute.some((pt) => obstacles.includes(`${pt.r},${pt.c}`));
    const wasBlocked = bot.status === 'BLOCKED';

    if (!hitObstacle && !wasBlocked) return;

    const pickup = activeMissionMeta.pickup;
    const drop = activeMissionMeta.drop;
    const newPath =
      activeMissionMeta.phase === 'TO_PICKUP' && pickup && drop
        ? [
            ...findShortestPath({ r: bot.r, c: bot.c }, pickup, blockedSet),
            ...findShortestPath(pickup, drop, blockedSet),
          ]
        : findShortestPath({ r: bot.r, c: bot.c }, goal, blockedSet);

    if (newPath.length > 0) {
      setActiveRoute(newPath);
      setRobots((prev) => ({
        ...prev,
        [bot.id]: { ...prev[bot.id], status: 'MOVING', goal },
      }));
      appendLog(`${bot.id} dynamic reroute (${newPath.length} steps) → ${activeMissionMeta.route}`);
    } else {
      setActiveRoute([]);
      setRobots((prev) => ({
        ...prev,
        [bot.id]: { ...prev[bot.id], status: 'BLOCKED', speed: 0, ultrasonic: 14 },
      }));
      appendLog(`${bot.id} path blocked toward [${goal.r}, ${goal.c}] — waiting for clear aisle`);
    }
  }, [obstacles]);

  // Step-by-step path execution loop
  useEffect(() => {
    if (!activeMissionMeta || activeRoute.length === 0) {
      clearInterval(stepTimerRef.current);
      return;
    }

    const stepMs = simSpeed === 'TURBO' ? 140 : 280;
    const botId = activeMissionMeta.bot;

    stepTimerRef.current = setInterval(() => {
      setActiveRoute((prevRoute) => {
        if (prevRoute.length === 0) {
          clearInterval(stepTimerRef.current);
          return [];
        }

        const nextPt = prevRoute[0];
        const remaining = prevRoute.slice(1);

        if (obstacles.includes(`${nextPt.r},${nextPt.c}`)) {
          const goal = activeMissionMeta.goal || prevRoute[prevRoute.length - 1];
          const altPath = findShortestPath(
            { r: robots[botId].r, c: robots[botId].c },
            goal,
            blockedSet
          );
          if (altPath.length > 0) {
            appendLog(`${botId} avoided obstacle ahead via alternate route`);
            return altPath;
          }
          setRobots((prev) => ({
            ...prev,
            [botId]: { ...prev[botId], status: 'BLOCKED', speed: 0, ultrasonic: 14 },
          }));
          return [];
        }

        setRobots((prev) => {
          const curr = prev[botId];
          const dr = nextPt.r - curr.r;
          const dc = nextPt.c - curr.c;
          const heading =
            dr === -1 ? 0 : dc === 1 ? 90 : dr === 1 ? 180 : dc === -1 ? 270 : curr.heading;
          const nextBattery = Math.max(10, +(curr.battery - 0.35).toFixed(1));

          return {
            ...prev,
            [botId]: {
              ...curr,
              r: nextPt.r,
              c: nextPt.c,
              heading,
              status: 'MOVING',
              speed: simSpeed === 'TURBO' ? 1.15 : 0.72,
              battery: nextBattery,
              ultrasonic: Math.floor(70 + Math.random() * 55),
              temp: +(31.8 + Math.random() * 1.9).toFixed(1),
            },
          };
        });

        if (remaining.length === 0) {
          clearInterval(stepTimerRef.current);
          const finishedMeta = activeMissionMeta;
          setActiveMissionMeta(null);

          setRobots((prev) => {
            const curr = prev[botId];
            const atChargeDock = curr.r === ZONES.CHRG.r && curr.c === ZONES.CHRG.c;
            return {
              ...prev,
              [botId]: {
                ...curr,
                status: atChargeDock ? 'CHARGING' : 'IDLE',
                speed: 0,
                goal: null,
                autoCharging: atChargeDock ? true : false,
                rfid: finishedMeta.rfid || curr.rfid,
              },
            };
          });

          if (finishedMeta.shelfId) {
            setShelves((prev) =>
              prev.map((s) =>
                s.id === finishedMeta.shelfId ? { ...s, stock: Math.max(0, s.stock - 1) } : s
              )
            );
          }

          if (finishedMeta.missionId) {
            setMissions((prev) =>
              prev.map((m) => (m.id === finishedMeta.missionId ? { ...m, status: 'DONE' } : m))
            );
          }

          appendLog(`${finishedMeta.missionId || 'Task'} completed on ${botId} (${finishedMeta.route})`);
        }

        return remaining;
      });
    }, stepMs);

    return () => clearInterval(stepTimerRef.current);
  }, [activeMissionMeta, activeRoute, simSpeed, obstacles, blockedSet, robots]);

  // Smart Charging & Low-Battery Auto-Return to CHRG bay
  useEffect(() => {
    const chargerTimer = setInterval(() => {
      setRobots((prev) => {
        let changed = false;
        const next = { ...prev };

        Object.keys(next).forEach((id) => {
          const b = next[id];
          const nearCharge = Math.abs(b.r - ZONES.CHRG.r) + Math.abs(b.c - ZONES.CHRG.c) <= 1;

          if (nearCharge && b.status !== 'MOVING' && b.battery < 100) {
            changed = true;
            const boosted = Math.min(100, +(b.battery + 1.8).toFixed(1));
            next[id] = {
              ...b,
              battery: boosted,
              status: boosted >= 100 ? 'IDLE' : 'CHARGING',
              autoCharging: boosted < 100,
              speed: 0,
            };
          } else if (
            b.battery <= LOW_BATTERY_THRESHOLD &&
            !b.autoCharging &&
            b.status !== 'CHARGING'
          ) {
            const chargeDockAdjacent = getAdjacentWalkable(ZONES.CHRG, blockedSet);
            const pathToCharge = findShortestPath({ r: b.r, c: b.c }, chargeDockAdjacent, blockedSet);
            if (pathToCharge.length > 0) {
              changed = true;
              next[id] = {
                ...b,
                autoCharging: true,
                status: 'MOVING',
                goal: chargeDockAdjacent,
              };
              if (id === selectedRobotId) {
                setActiveRoute(pathToCharge);
                setActiveMissionMeta({
                  missionId: `CHG-${Math.floor(100 + Math.random() * 900)}`,
                  bot: id,
                  route: 'AUTO → CHRG',
                  goal: chargeDockAdjacent,
                  phase: 'TO_CHARGE',
                });
              }
              appendLog(`${id} low battery (${b.battery}%) — auto-routing to CHRG`);
            }
          }
        });

        return changed ? next : prev;
      });
    }, 1000);

    return () => clearInterval(chargerTimer);
  }, [blockedSet, selectedRobotId]);

  const handleMove = (dr, dc) => {
    clearInterval(stepTimerRef.current);
    setActiveRoute([]);
    setActiveMissionMeta(null);

    const rId = selectedRobotId;
    const heading =
      dr === -1 ? 0 : dc === 1 ? 90 : dr === 1 ? 180 : dc === -1 ? 270 : robots[rId].heading;

    setRobots((prev) => {
      const curr = prev[rId];
      const nr = Math.max(0, Math.min(ROWS - 1, curr.r + dr));
      const nc = Math.max(0, Math.min(COLS - 1, curr.c + dc));

      if (obstacles.includes(`${nr},${nc}`)) {
        appendLog(`${rId} obstacle stop at [${nr}, ${nc}]`);
        return {
          ...prev,
          [rId]: { ...curr, heading, status: 'OBSTACLE_STOP', ultrasonic: 15, speed: 0 },
        };
      }

      if (blockedSet.has(`${nr},${nc}`)) {
        return {
          ...prev,
          [rId]: { ...curr, heading, status: 'IDLE', speed: 0 },
        };
      }

      return {
        ...prev,
        [rId]: {
          ...curr,
          r: nr,
          c: nc,
          heading,
          status: 'MOVING',
          speed: simSpeed === 'TURBO' ? 1.15 : 0.65,
          ultrasonic: Math.floor(65 + Math.random() * 60),
          temp: +(31.5 + Math.random() * 2.1).toFixed(1),
          battery: Math.max(10, +(curr.battery - 0.15).toFixed(1)),
        },
      };
    });
  };

  const handleRotate = (deltaDeg) => {
    setRobots((prev) => {
      const curr = prev[selectedRobotId];
      const nextHeading = (curr.heading + deltaDeg + 360) % 360;
      return {
        ...prev,
        [selectedRobotId]: { ...curr, heading: nextHeading },
      };
    });
  };

  const handleStop = () => {
    clearInterval(stepTimerRef.current);
    setActiveRoute([]);
    setActiveMissionMeta(null);
    setRobots((prev) => ({
      ...prev,
      [selectedRobotId]: { ...prev[selectedRobotId], status: 'E_STOP', speed: 0, goal: null },
    }));
    appendLog(`E-STOP engaged on ${selectedRobotId}`);
  };

  const launchMissionItem = (missionItem) => {
    const botId = missionItem.bot || selectedRobotId;
    const bot = robots[botId] || activeBot;
    const shelf = shelves.find((s) => s.id === missionItem.shelfId) || activeShelf;
    const zone = ZONES[missionItem.dropZone] || ZONES[dropZone] || ZONES.CHRG;

    const pickup = getAdjacentWalkable(shelf, blockedSet);
    const drop = getAdjacentWalkable(zone, blockedSet);
    const path = [
      ...findShortestPath({ r: bot.r, c: bot.c }, pickup, blockedSet),
      ...findShortestPath(pickup, drop, blockedSet),
    ];

    setSelectedRobotId(botId);
    setMissions((prev) =>
      sortQueueByPriority(
        prev.map((m) => (m.id === missionItem.id ? { ...m, status: 'ACTIVE' } : m))
      )
    );
    setRobots((prev) => ({
      ...prev,
      [botId]: {
        ...prev[botId],
        status: 'MOVING',
        goal: drop,
        autoCharging: zone.id === 'CHRG',
      },
    }));
    setActiveRoute(path);
    setActiveMissionMeta({
      missionId: missionItem.id,
      bot: botId,
      shelfId: shelf.id,
      rfid: shelf.rfid,
      route: missionItem.route,
      pickup,
      drop,
      goal: drop,
      phase: 'TO_PICKUP',
    });
    appendLog(`Dispatched ${missionItem.id} (${botId}): ${missionItem.route} [${missionItem.priority}]`);
  };

  const handleDispatch = () => {
    const zone = ZONES[dropZone] || ZONES.CHRG;
    const mId = `M-${Math.floor(100 + Math.random() * 900)}`;
    const newMission = {
      id: mId,
      bot: selectedRobotId,
      shelfId: activeShelf.id,
      dropZone: zone.id,
      route: `${activeShelf.id} → ${zone.label}`,
      priority,
      status: activeMissionMeta ? 'QUEUED' : 'ACTIVE',
    };

    setMissions((prev) => sortQueueByPriority([newMission, ...prev.slice(0, 14)]));

    if (!activeMissionMeta) {
      launchMissionItem(newMission);
    } else {
      appendLog(`Queued ${mId} (${selectedRobotId}: ${newMission.route}, ${priority})`);
    }
  };

  const handleRunNextQueued = () => {
    if (activeMissionMeta) {
      appendLog('Current mission is still running — wait or press STOP');
      return;
    }
    const ordered = sortQueueByPriority(missions);
    const nextQueued = ordered.find((m) => m.status === 'QUEUED');
    if (!nextQueued) {
      appendLog('No queued missions remaining');
      return;
    }
    launchMissionItem(nextQueued);
  };

  const handleToggleObstacleCell = (r, c) => {
    if (!obstacleMode) return;
    const key = `${r},${c}`;
    if (blockedSet.has(key) && !obstacles.includes(key)) return;
    if (Object.values(robots).some((b) => b.r === r && b.c === c)) return;

    setObstacles((prev) => {
      const exists = prev.includes(key);
      appendLog(exists ? `Cleared cargo block [${r}, ${c}]` : `Placed cargo block [${r}, ${c}]`);
      return exists ? prev.filter((k) => k !== key) : [...prev, key];
    });
  };

  const handleRefill = (id) => {
    setShelves((prev) => prev.map((s) => (s.id === id ? { ...s, stock: s.max } : s)));
    appendLog(`Refilled rack ${id} to full stock`);
  };

  const handleExportCsv = () => {
    const csv = [
      ['Rack', 'Item', 'SKU', 'RFID', 'Stock', 'Max'],
      ...shelves.map((s) => [s.id, s.name, s.sku, s.rfid, s.stock, s.max]),
    ]
      .map((row) => row.join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'warehouse-inventory.csv';
    link.click();
    URL.revokeObjectURL(url);
    appendLog('Exported warehouse-inventory.csv');
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') handleMove(-1, 0);
      else if (k === 's' || e.key === 'ArrowDown') handleMove(1, 0);
      else if (k === 'a' || e.key === 'ArrowLeft') handleMove(0, -1);
      else if (k === 'd' || e.key === 'ArrowRight') handleMove(0, 1);
      else if (k === 'q') handleRotate(-45);
      else if (k === 'e') handleRotate(45);
      else if (e.key === ' ') {
        e.preventDefault();
        handleStop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => () => clearInterval(stepTimerRef.current), []);

  const orderedMissions = useMemo(() => sortQueueByPriority(missions), [missions]);

  return (
    <div className="console-shell">
      <header className="top-bar">
        <div className="brand-block">
          <div className="brand-badge">AMR</div>
          <div>
            <div className="brand-name">Warehouse Rover Command</div>
            <div className="brand-meta">Industrial Floor Twin • Fleet &amp; Aisle Control</div>
          </div>
        </div>

        <nav className="utility-nav">
          <button
            className={activeDrawer === 'cameras' ? 'nav-btn active' : 'nav-btn'}
            onClick={() => setActiveDrawer((d) => (d === 'cameras' ? null : 'cameras'))}
          >
            Cameras
          </button>
          <button
            className={activeDrawer === 'inventory' ? 'nav-btn active' : 'nav-btn'}
            onClick={() => setActiveDrawer((d) => (d === 'inventory' ? null : 'inventory'))}
          >
            Racks &amp; Refill
          </button>
          <button
            className={activeDrawer === 'logs' ? 'nav-btn active' : 'nav-btn'}
            onClick={() => setActiveDrawer((d) => (d === 'logs' ? null : 'logs'))}
          >
            Missions &amp; Logs
          </button>
        </nav>

        <div className="top-actions">
          <span className="pill-ok">● Online</span>
          <span className="pill-batt">{activeBot.battery.toFixed(0)}% Batt</span>
          <button className="btn-estop" onClick={handleStop}>
            E-STOP
          </button>
          <div className="speed-box">
            <button
              className={simSpeed === 'NORMAL' ? 'active' : ''}
              onClick={() => setSimSpeed('NORMAL')}
            >
              1x
            </button>
            <button
              className={simSpeed === 'TURBO' ? 'active' : ''}
              onClick={() => setSimSpeed('TURBO')}
            >
              2x
            </button>
          </div>
        </div>
      </header>

      {activeDrawer && (
        <div className="drawer-backdrop" onClick={() => setActiveDrawer(null)}>
          <div className="drawer-card" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <h3>
                {activeDrawer === 'cameras' && `${activeBot.id} — Camera Channels`}
                {activeDrawer === 'inventory' && 'Rack Stock & Refill Control'}
                {activeDrawer === 'logs' && 'Mission Queue & System Log'}
              </h3>
              <div className="drawer-head-actions">
                {activeDrawer === 'logs' && (
                  <button className="btn-sub" onClick={handleRunNextQueued}>
                    Run Next Queued
                  </button>
                )}
                {activeDrawer === 'inventory' && (
                  <button className="btn-sub" onClick={handleExportCsv}>
                    Export CSV
                  </button>
                )}
                <button className="btn-close" onClick={() => setActiveDrawer(null)}>
                  ✕
                </button>
              </div>
            </div>

            {activeDrawer === 'cameras' && (
              <div className="cam-grid">
                <div className="cam-box">
                  <div className="cam-top"><span>FRONT OPTICAL</span><span>● LIVE</span></div>
                  <div className="cam-body">
                    <strong>Heading {activeBot.heading}°</strong>
                    <span>Sonar Clearance: {activeBot.ultrasonic} cm</span>
                  </div>
                </div>
                <div className="cam-box">
                  <div className="cam-top"><span>AISLE TRACK</span><span>● LIVE</span></div>
                  <div className="cam-body">
                    <strong>{activeBot.ir}</strong>
                    <span>Position [{activeBot.r}, {activeBot.c}]</span>
                  </div>
                </div>
                <div className="cam-box">
                  <div className="cam-top"><span>RFID SCANNER</span><span>● LIVE</span></div>
                  <div className="cam-body">
                    <strong>{activeBot.rfid}</strong>
                    <span>Motor Temp: {activeBot.temp}°C</span>
                  </div>
                </div>
              </div>
            )}

            {activeDrawer === 'inventory' && (
              <div className="rack-grid">
                {shelves.map((s) => {
                  const pct = Math.round((s.stock / s.max) * 100);
                  return (
                    <div key={s.id} className="rack-item">
                      <div className="rack-item-top">
                        <strong>{s.id} • {s.name}</strong>
                        <span>{s.stock}/{s.max}</span>
                      </div>
                      <div className="meter-track">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                      <div className="rack-item-foot">
                        <span>{s.rfid}</span>
                        <button onClick={() => handleRefill(s.id)}>Refill</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeDrawer === 'logs' && (
              <div className="drawer-split">
                <div className="mission-stack">
                  {orderedMissions.length === 0 ? (
                    <div className="muted-empty">No missions in queue</div>
                  ) : (
                    orderedMissions.map((m) => (
                      <div key={m.id} className="m-line">
                        <span>
                          <strong>{m.id}</strong> • {m.bot} ({m.route}) • <em>{m.priority}</em>
                        </span>
                        <span className={`tag-${m.status.toLowerCase()}`}>{m.status}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="console-log">
                  {logs.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <main className="workspace-grid">
        <section className="surface map-surface">
          <div className="surface-head">
            <div>
              <h2>Warehouse Floor Map &amp; Aisles</h2>
              <p>
                {activeBot.id} [{activeBot.r}, {activeBot.c}] • {activeBot.status} •{' '}
                {activeBot.speed.toFixed(2)} m/s
              </p>
            </div>
            <button
              className={obstacleMode ? 'btn-sub active' : 'btn-sub'}
              onClick={() => setObstacleMode((v) => !v)}
            >
              {obstacleMode ? 'Obstacle Mode: ON' : '+/- Obstacles'}
            </button>
          </div>

          <div className="map-frame">
            <div
              className="arena-grid"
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
                  const isMainAisle = r === 1 || r === 4 || r === 7;
                  const isCrossAisle = c === 2 || c === 11;

                  let cls = 'tile';
                  if (isMainAisle) cls += ' tile-main-aisle';
                  if (isCrossAisle) cls += ' tile-cross-aisle';

                  if (shelf) {
                    cls += ' tile-rack';
                    if (shelf.id === activeShelf.id) cls += ' tile-selected';
                    const fillPct = Math.round((shelf.stock / shelf.max) * 100);
                    return (
                      <div
                        key={key}
                        className={cls}
                        title={`${shelf.id} • ${shelf.name} (${shelf.stock}/${shelf.max})`}
                        onClick={() => setSelectedShelfId(shelf.id)}
                      >
                        <div className="rack-unit">
                          <span className="rack-code">{shelf.id}</span>
                          <span className="rack-bar">
                            <i style={{ width: `${fillPct}%` }} />
                          </span>
                        </div>
                      </div>
                    );
                  }

                  if (zone) {
                    cls += ` tile-${zone.type} tile-bay`;
                    return (
                      <div
                        key={key}
                        className={cls}
                        title={`${zone.label} Bay [${r}, ${c}]`}
                      >
                        <span className="bay-tag">{zone.label}</span>
                      </div>
                    );
                  }

                  if (isObs) {
                    cls += ' tile-obs';
                    return (
                      <div
                        key={key}
                        className={cls}
                        title={`Cargo Block [${r}, ${c}]`}
                        onClick={() => handleToggleObstacleCell(r, c)}
                      >
                        <div className="pallet-crate">
                          <span className="pallet-stripe" />
                        </div>
                      </div>
                    );
                  }

                  if (isRoute) {
                    cls += ' tile-route';
                  }

                  return (
                    <div
                      key={key}
                      className={cls}
                      title={`[${r}, ${c}]`}
                      onClick={() => handleToggleObstacleCell(r, c)}
                    >
                      {bot ? (
                        <div
                          className={`amr-chassis ${
                            bot.id === selectedRobotId ? 'primary' : 'secondary'
                          } ${bot.status === 'BLOCKED' ? 'is-blocked' : ''} ${
                            bot.status === 'CHARGING' ? 'is-charging' : ''
                          }`}
                          style={{ transform: `rotate(${bot.heading}deg)` }}
                          title={`${bot.id} • ${bot.status} • ${bot.battery.toFixed(0)}%`}
                        >
                          <span className="amr-lidar" />
                          <span className="amr-arrow">▲</span>
                        </div>
                      ) : isRoute ? (
                        <span className="path-node" />
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="map-legend">
            <div className="legend-items">
              <span><i className="sw rack" /> Shelving Rack</span>
              <span><i className="sw zone" /> RECV / CHRG / SHIP</span>
              <span><i className="sw route" /> Path</span>
              <span><i className="sw obs" /> Cargo Block</span>
            </div>
            <div className="active-rack-info">
              Rack <strong>{activeShelf.id}</strong> ({activeShelf.name}) •{' '}
              <strong>{activeShelf.stock}/{activeShelf.max}</strong>
            </div>
          </div>
        </section>

        <aside className="side-stack">
          <section className="surface">
            <div className="surface-head">
              <h2>Rover Control</h2>
              <p>{activeBot.name}</p>
            </div>

            <div className="unit-picker">
              {Object.values(robots).map((unit) => (
                <button
                  key={unit.id}
                  className={unit.id === selectedRobotId ? 'unit-card active' : 'unit-card'}
                  onClick={() => setSelectedRobotId(unit.id)}
                >
                  <strong>{unit.id}</strong>
                  <span>{unit.battery.toFixed(0)}% • {unit.status}</span>
                </button>
              ))}
            </div>

            <div className="drive-pad">
              <button className="drive-key" onClick={() => handleRotate(-45)}>Q</button>
              <button className="drive-key" onClick={() => handleMove(-1, 0)}>W</button>
              <button className="drive-key" onClick={() => handleRotate(45)}>E</button>
              <button className="drive-key" onClick={() => handleMove(0, -1)}>A</button>
              <button className="drive-key stop" onClick={handleStop}>STOP</button>
              <button className="drive-key" onClick={() => handleMove(0, 1)}>D</button>
              <span />
              <button className="drive-key" onClick={() => handleMove(1, 0)}>S</button>
              <span />
            </div>

            <div className="drive-caption">
              Q/E: Yaw • W/A/S/D or Arrows: Drive • Space: Stop
            </div>
          </section>

          <section className="surface">
            <div className="surface-head">
              <h2>Sensor Telemetry &amp; Dispatch</h2>
              <p>[{activeBot.r}, {activeBot.c}]</p>
            </div>

            <div className="kpi-grid">
              <div className="kpi-box">
                <small>Battery</small>
                <strong>{activeBot.battery.toFixed(1)}%</strong>
                <span>Heading {activeBot.heading}°</span>
              </div>
              <div className="kpi-box">
                <small>Ultrasonic</small>
                <strong>{activeBot.ultrasonic} cm</strong>
                <span>{activeBot.ultrasonic < 25 ? 'Obstacle Close' : 'Clearance OK'}</span>
              </div>
              <div className="kpi-box">
                <small>IR &amp; Temp</small>
                <strong>{activeBot.ir}</strong>
                <span>Driver {activeBot.temp}°C</span>
              </div>
              <div className="kpi-box">
                <small>RFID Tag</small>
                <strong>{activeBot.rfid}</strong>
                <span>Speed {activeBot.speed.toFixed(2)} m/s</span>
              </div>
            </div>

            <div className="dispatch-box">
              <div className="dispatch-row">
                <select value={selectedShelfId} onChange={(e) => setSelectedShelfId(e.target.value)}>
                  {shelves.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} • {s.name}
                    </option>
                  ))}
                </select>
                <select value={dropZone} onChange={(e) => setDropZone(e.target.value)}>
                  <option value="CHRG">Charging</option>
                  <option value="SHIP">Shipping</option>
                  <option value="RECV">Receiving</option>
                </select>
                <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                </select>
              </div>
              <button className="btn-dispatch" onClick={handleDispatch}>
                Dispatch {activeBot.id}
              </button>
            </div>
          </section>
        </aside>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CommandCenter />
    </ErrorBoundary>
  );
}