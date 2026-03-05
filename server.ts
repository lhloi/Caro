import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import cors from "cors";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  app.use(cors());

  // Game state management
  const rooms = new Map<string, {
    players: { id: string, symbol: 'X' | 'O', name: string }[],
    board: (string | null)[][],
    turn: 'X' | 'O',
    winner: string | null,
    size: number
  }>();

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-room", ({ roomId, playerName }) => {
      let room = rooms.get(roomId);
      
      if (!room) {
        room = {
          players: [],
          board: Array(15).fill(null).map(() => Array(15).fill(null)),
          turn: 'X',
          winner: null,
          size: 15
        };
        rooms.set(roomId, room);
      }

      if (room.players.length < 2) {
        const symbol = room.players.length === 0 ? 'X' : 'O';
        room.players.push({ id: socket.id, symbol, name: playerName });
        socket.join(roomId);
        
        io.to(roomId).emit("room-update", room);
        console.log(`User ${playerName} joined room ${roomId} as ${symbol}`);
      } else {
        socket.emit("error", "Room is full");
      }
    });

    socket.on("make-move", ({ roomId, row, col }) => {
      const room = rooms.get(roomId);
      if (!room || room.winner) return;

      const player = room.players.find(p => p.id === socket.id);
      if (!player || player.symbol !== room.turn) return;

      if (room.board[row][col] === null) {
        room.board[row][col] = player.symbol;
        
        if (checkWin(room.board, row, col, player.symbol)) {
          room.winner = player.symbol;
        } else {
          room.turn = room.turn === 'X' ? 'O' : 'X';
        }
        
        io.to(roomId).emit("room-update", room);
      }
    });

    socket.on("reset-game", (roomId) => {
      const room = rooms.get(roomId);
      if (room) {
        room.board = Array(room.size).fill(null).map(() => Array(room.size).fill(null));
        room.turn = 'X';
        room.winner = null;
        io.to(roomId).emit("room-update", room);
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      for (const [roomId, room] of rooms.entries()) {
        const playerIndex = room.players.findIndex(p => p.id === socket.id);
        if (playerIndex !== -1) {
          room.players.splice(playerIndex, 1);
          if (room.players.length === 0) {
            rooms.delete(roomId);
          } else {
            io.to(roomId).emit("room-update", room);
          }
        }
      }
    });
  });

  function checkWin(board: (string | null)[][], row: number, col: number, symbol: string) {
    const size = board.length;
    const directions = [
      [0, 1],  // horizontal
      [1, 0],  // vertical
      [1, 1],  // diagonal \
      [1, -1]  // diagonal /
    ];

    for (const [dr, dc] of directions) {
      let count = 1;
      
      // Check one direction
      for (let i = 1; i < 5; i++) {
        const r = row + dr * i;
        const c = col + dc * i;
        if (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === symbol) {
          count++;
        } else break;
      }
      
      // Check opposite direction
      for (let i = 1; i < 5; i++) {
        const r = row - dr * i;
        const c = col - dc * i;
        if (r >= 0 && r < size && c >= 0 && c < size && board[r][c] === symbol) {
          count++;
        } else break;
      }

      if (count >= 5) return true;
    }
    return false;
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  const PORT = 3000;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
