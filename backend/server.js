import { WebSocketServer } from 'ws';

const PORT = 8080;
const wss = new WebSocketServer({ port: PORT });

console.log(`WebSocket bridge listening on ws://localhost:${PORT}`);

wss.on('connection', (ws) => {
  console.log('[WS] Client connected');

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }

    console.log('[WS] Event:', message.type || 'DATA', message.robotId || '');

    // Broadcast telemetry/commands to other connected clients (UI / ESP32)
    for (const client of wss.clients) {
      if (client !== ws && client.readyState === 1) {
        client.send(JSON.stringify(message));
      }
    }
  });

  ws.on('close', () => {
    console.log('[WS] Client disconnected');
  });
});