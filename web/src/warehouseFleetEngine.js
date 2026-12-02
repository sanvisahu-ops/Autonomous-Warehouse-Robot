// Core Fleet Engine: A* Pathfinding, Dynamic Rerouting, Mission Queue & Auto-Charging

export function buildBlockedSet(obstacles = [], staticBlockedCells = []) {
  const blocked = new Set();

  for (const item of obstacles) {
    if (!item) continue;
    if (typeof item === "string") blocked.add(item);
    else if (typeof item.r === "number" && typeof item.c === "number") {
      blocked.add(`${item.r},${item.c}`);
    }
  }

  for (const item of staticBlockedCells) {
    if (!item) continue;
    if (typeof item === "string") blocked.add(item);
    else if (typeof item.r === "number" && typeof item.c === "number") {
      blocked.add(`${item.r},${item.c}`);
    }
  }

  return blocked;
}

export function findAStarPath({
  start,
  goal,
  rows,
  cols,
  obstacles = [],
  otherBotPositions = [],
  staticBlockedCells = [],
}) {
  if (
    !start ||
    !goal ||
    start.r < 0 ||
    start.r >= rows ||
    start.c < 0 ||
    start.c >= cols ||
    goal.r < 0 ||
    goal.r >= rows ||
    goal.c < 0 ||
    goal.c >= cols
  ) {
    return [];
  }

  if (start.r === goal.r && start.c === goal.c) {
    return [{ r: goal.r, c: goal.c }];
  }

  const blocked = buildBlockedSet(obstacles, staticBlockedCells);
  const occupiedByOthers = new Set(
    otherBotPositions.filter(Boolean).map((p) => `${p.r},${p.c}`)
  );

  const goalKey = `${goal.r},${goal.c}`;
  blocked.delete(goalKey);

  const startKey = `${start.r},${start.c}`;
  const openSet = [startKey];
  const cameFrom = new Map();

  const gScore = new Map([[startKey, 0]]);
  const h = (r, c) => Math.abs(r - goal.r) + Math.abs(c - goal.c);
  const fScore = new Map([[startKey, h(start.r, start.c)]]);

  const dirs = [
    { dr: -1, dc: 0 },
    { dr: 1, dc: 0 },
    { dr: 0, dc: -1 },
    { dr: 0, dc: 1 },
  ];

  while (openSet.length > 0) {
    openSet.sort(
      (a, b) => (fScore.get(a) ?? Infinity) - (fScore.get(b) ?? Infinity)
    );
    const currentKey = openSet.shift();

    if (currentKey === goalKey) {
      const path = [];
      let curr = currentKey;
      while (curr) {
        const [r, c] = curr.split(",").map(Number);
        path.unshift({ r, c });
        curr = cameFrom.get(curr);
      }
      if (path.length > 0 && path[0].r === start.r && path[0].c === start.c) {
        path.shift();
      }
      return path;
    }

    const [cr, cc] = currentKey.split(",").map(Number);

    for (const { dr, dc } of dirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;

      const neighborKey = `${nr},${nc}`;
      if (blocked.has(neighborKey)) continue;

      const stepCost =
        occupiedByOthers.has(neighborKey) && neighborKey !== goalKey ? 25 : 1;

      const tentativeG = (gScore.get(currentKey) ?? Infinity) + stepCost;
      if (tentativeG < (gScore.get(neighborKey) ?? Infinity)) {
        cameFrom.set(neighborKey, currentKey);
        gScore.set(neighborKey, tentativeG);
        fScore.set(neighborKey, tentativeG + h(nr, nc));
        if (!openSet.includes(neighborKey)) {
          openSet.push(neighborKey);
        }
      }
    }
  }

  return [];
}

export function rerouteActiveRobots({
  robots,
  obstacles,
  rows,
  cols,
  staticBlockedCells = [],
}) {
  const blockedSet = buildBlockedSet(obstacles, staticBlockedCells);
  const newLogs = [];
  let anyChanged = false;

  const updatedRobots = robots.map((bot, idx) => {
    const path = Array.isArray(bot.path) ? bot.path : [];
    const goal = bot.goal || (path.length > 0 ? path[path.length - 1] : null);

    if (!goal || path.length === 0) return bot;

    const pathBlocked = path.some((step) =>
      blockedSet.has(`${step.r},${step.c}`)
    );
    const currentlyBlocked = bot.status === "BLOCKED";

    if (!pathBlocked && !currentlyBlocked) return bot;

    const otherPositions = robots
      .filter((_, i) => i !== idx && robots[i]?.pos)
      .map((r) => r.pos);

    const newPath = findAStarPath({
      start: bot.pos,
      goal,
      rows,
      cols,
      obstacles,
      otherBotPositions: otherPositions,
      staticBlockedCells,
    });

    anyChanged = true;
    const nowTime = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    if (newPath.length > 0) {
      newLogs.push({
        id: `${Date.now()}-${bot.id}-reroute`,
        time: nowTime,
        type: "REROUTE",
        message: `${bot.id} ne obstacle detect karke naya route (${newPath.length} steps) liya → [${goal.r}, ${goal.c}]`,
      });

      return {
        ...bot,
        path: newPath,
        goal,
        status: "MOVING",
        rerouteCount: (bot.rerouteCount || 0) + 1,
      };
    }

    if (bot.status !== "BLOCKED") {
      newLogs.push({
        id: `${Date.now()}-${bot.id}-blocked`,
        time: nowTime,
        type: "BLOCKED",
        message: `${bot.id} ka [${goal.r}, ${goal.c}] tak rasta block hai — clearing ka wait jaari`,
      });
    }

    return {
      ...bot,
      path: [],
      goal,
      status: "BLOCKED",
    };
  });

  return { updatedRobots, newLogs, anyChanged };
}

export function sortMissionQueue(queue = []) {
  const priorityWeight = { HIGH: 0, NORMAL: 1, LOW: 2 };
  return [...queue].sort((a, b) => {
    if (a.status === "ACTIVE" && b.status !== "ACTIVE") return -1;
    if (b.status === "ACTIVE" && a.status !== "ACTIVE") return 1;
    const pa = priorityWeight[(a.priority || "NORMAL").toUpperCase()] ?? 1;
    const pb = priorityWeight[(b.priority || "NORMAL").toUpperCase()] ?? 1;
    return pa - pb;
  });
}