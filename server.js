const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));

const rooms = new Map();
const MAX_PLAYERS = 10;

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({length: 5}, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function publicRoom(room) {
  return {
    code: room.code,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, team: p.team, skin: p.skin, score: p.score
    })),
    started: room.started,
    maxPlayers: MAX_PLAYERS
  };
}

function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}

function assignTeam(room) {
  const blue = [...room.players.values()].filter(p => p.team === "blue").length;
  const red = [...room.players.values()].filter(p => p.team === "red").length;
  return blue <= red ? "blue" : "red";
}

io.on("connection", socket => {
  socket.on("room:create", ({name, skin}, cb) => {
    const code = makeCode();
    const room = {code, players: new Map(), started: false, scores: {blue: 0, red: 0}};
    rooms.set(code, room);
    joinRoom(socket, room, name, skin, cb);
  });

  socket.on("room:join", ({code, name, skin}, cb) => {
    const room = rooms.get(String(code || "").toUpperCase().trim());
    if (!room) return cb?.({ok:false, error:"Sala não encontrada. Confira o código."});
    if (room.started) return cb?.({ok:false, error:"A partida já começou."});
    if (room.players.size >= MAX_PLAYERS) return cb?.({ok:false, error:"Sala cheia (máximo de 10)."});
    joinRoom(socket, room, name, skin, cb);
  });

  function joinRoom(socket, room, name, skin, cb) {
    const cleanName = String(name || "Macaco").trim().slice(0, 16) || "Macaco";
    const player = {
      id: socket.id, name: cleanName, team: assignTeam(room),
      skin: sanitizeSkin(skin), score: 0,
      pos: {x: room.players.size % 2 ? 3 : -3, y: 0, z: Math.floor(room.players.size / 2) * 2}
    };
    room.players.set(socket.id, player);
    socket.join(room.code);
    socket.data.roomCode = room.code;
    cb?.({ok:true, code:room.code, id:socket.id});
    emitRoom(room);
  }

  socket.on("player:move", data => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!player || !room.started) return;
    const x = Number(data?.x), z = Number(data?.z), rot = Number(data?.rot);
    if (![x,z,rot].every(Number.isFinite)) return;
    player.pos = {x: Math.max(-19, Math.min(19, x)), y:0, z:Math.max(-19, Math.min(19,z))};
    player.rot = rot;
    socket.to(room.code).volatile.emit("player:moved", {id:socket.id, pos:player.pos, rot});
  });

  socket.on("match:start", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || [...room.players.keys()][0] !== socket.id || room.started) return;
    room.started = true;
    room.startedAt = Date.now();
    emitRoom(room);
    io.to(room.code).emit("match:started", {scores:room.scores});
  });

  // Arcade paint-tag: cosmetic foam projectiles, with server-validated hit distance.
  socket.on("tag:try", data => {
    const room = rooms.get(socket.data.roomCode);
    const shooter = room?.players.get(socket.id);
    if (!room?.started || !shooter) return;
    const target = room.players.get(String(data?.targetId || ""));
    if (!target || target.team === shooter.team) return;
    const dx = target.pos.x - shooter.pos.x, dz = target.pos.z - shooter.pos.z;
    if (Math.hypot(dx,dz) > 3.2) return;
    target.pos = {x: target.team === "blue" ? -14 : 14, y:0, z:(Math.random()-.5)*10};
    shooter.score += 1;
    room.scores[shooter.team] += 1;
    io.to(room.code).emit("tag:scored", {
      shooter: shooter.name, target: target.name, team: shooter.team,
      scores: room.scores, playerScores: [...room.players.values()].map(p=>({id:p.id,score:p.score}))
    });
  });

  socket.on("chat:send", message => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!room || !player) return;
    const text = String(message || "").trim().slice(0,120);
    if (text) io.to(room.code).emit("chat:message", {name:player.name, text, team:player.team});
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room) return;
    room.players.delete(socket.id);
    if (!room.players.size) rooms.delete(code);
    else emitRoom(room);
  });
});

function sanitizeSkin(skin={}) {
  const allowed = {
    fur: ["#9b6845","#4d342b","#d5a45c","#777777","#e7e0d5","#b96f54"],
    shirt: ["#e8e8e8","#222222","#e34b4b","#3979dc","#e5bd36","#4ba36b","#9a63c7"],
    accessory: ["none","cap","helmet","glasses","bandana","crown"],
    set: ["none","banana","pirate","space","king"]
  };
  const pick = (key, fallback) => allowed[key].includes(skin[key]) ? skin[key] : fallback;
  return {
    fur: pick("fur","#9b6845"), shirt: pick("shirt","#3979dc"),
    accessory: pick("accessory","none"), set: pick("set","none")
  };
}

server.listen(PORT, () => console.log(`Monkey Arena rodando em http://localhost:${PORT}`));
