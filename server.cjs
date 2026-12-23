const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const {WebSocketServer, WebSocket} = require('ws');

const app = express();
const distDir = path.join(__dirname, 'dist');
const port = Number(process.env.PORT || 3001);
const serverInstanceId = `${process.pid}-${Math.random().toString(36).slice(2, 7)}`;

app.use(express.json());
app.get('/health', (_req, res) => {
  res.json({ok: true, serverInstanceId});
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

const server = http.createServer(app);
const wss = new WebSocketServer({server, path: '/ws'});
const rooms = new Map();

function makeId(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  for (let i = 0; i < length; i += 1) {
    value += chars[Math.floor(Math.random() * chars.length)];
  }
  return value;
}

function makeRoomCode() {
  let code = makeId();
  while (rooms.has(code)) code = makeId();
  return code;
}

function send(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

function roomSnapshot(room) {
  const players = Array.from(room.players.values()).map((player) => ({
    id: player.id,
    isHost: player.id === room.hostId,
  }));
  return {players};
}

function broadcastRoom(room, message, exceptSocket) {
  for (const player of room.players.values()) {
    if (player.socket !== exceptSocket) send(player.socket, message);
  }
}

function leaveRoom(socket) {
  const player = socket.remotePlayer;
  if (!player?.roomCode) return;
  const room = rooms.get(player.roomCode);
  if (!room) return;
  room.players.delete(player.id);
  if (room.players.size === 0) {
    rooms.delete(player.roomCode);
  } else {
    if (room.hostId === player.id) {
      room.hostId = room.players.values().next().value.id;
    }
    broadcastRoom(room, {type: 'presence', ...roomSnapshot(room)});
  }
}

wss.on('connection', (socket) => {
  socket.remotePlayer = null;

  socket.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      send(socket, {type: 'error', message: 'Invalid message'});
      return;
    }

    if (message.type === 'create') {
      leaveRoom(socket);
      const roomCode = makeRoomCode();
      const playerId = makeId(10);
      const room = {hostId: playerId, players: new Map()};
      room.players.set(playerId, {id: playerId, socket});
      rooms.set(roomCode, room);
      socket.remotePlayer = {roomCode, id: playerId};
      console.log(`[${serverInstanceId}] created lobby ${roomCode}`);
      send(socket, {type: 'room-created', roomCode, playerId, serverInstanceId, ...roomSnapshot(room)});
      return;
    }

    if (message.type === 'join') {
      const roomCode = String(message.roomCode || '').toUpperCase();
      const room = rooms.get(roomCode);
      if (!room) {
        console.warn(`[${serverInstanceId}] lobby ${roomCode} not found`);
        send(socket, {type: 'error', message: 'Lobby not found', serverInstanceId});
        return;
      }
      if (room.players.size >= 2) {
        send(socket, {type: 'error', message: 'Lobby is full'});
        return;
      }
      leaveRoom(socket);
      const playerId = makeId(10);
      room.players.set(playerId, {id: playerId, socket});
      socket.remotePlayer = {roomCode, id: playerId};
      console.log(`[${serverInstanceId}] player joined lobby ${roomCode}`);
      send(socket, {type: 'room-joined', roomCode, playerId, serverInstanceId, ...roomSnapshot(room)});
      broadcastRoom(room, {type: 'presence', ...roomSnapshot(room)}, socket);
      return;
    }

    const player = socket.remotePlayer;
    if (!player) {
      send(socket, {type: 'error', message: 'Join or create a lobby first'});
      return;
    }
    const room = rooms.get(player.roomCode);
    if (!room) return;

    if (message.type === 'event') {
      broadcastRoom(
        room,
        {type: 'event', sender: player.id, event: message.event},
        socket,
      );
      return;
    }

    if (message.type === 'ping') {
      send(socket, {type: 'pong'});
    }
  });

  socket.on('close', () => leaveRoom(socket));
  socket.on('error', () => leaveRoom(socket));
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Scum & Sovereignty multiplayer server listening on port ${port}`);
});
