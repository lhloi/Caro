/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { motion, AnimatePresence } from 'motion/react';
import { Users, User, Cpu, RotateCcw, ArrowLeft, Trophy, Hash, Send } from 'lucide-react';

type Symbol = 'X' | 'O';
type Player = { id: string; symbol: Symbol; name: string };
type GameState = {
  players: Player[];
  board: (Symbol | null)[][];
  turn: Symbol;
  winner: Symbol | null;
  size: number;
};

const BOARD_SIZE = 15;

export default function App() {
  const [mode, setMode] = useState<'lobby' | 'multiplayer' | 'ai'>('lobby');
  const [roomId, setRoomId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);

  // AI Game State
  const [aiBoard, setAiBoard] = useState<(Symbol | null)[][]>(
    Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null))
  );
  const [aiTurn, setAiTurn] = useState<Symbol>('X');
  const [aiWinner, setAiWinner] = useState<Symbol | null>(null);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('room-update', (state: GameState) => {
      setGameState(state);
    });

    newSocket.on('error', (msg: string) => {
      alert(msg);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const joinRoom = () => {
    if (!roomId || !playerName) return;
    socket?.emit('join-room', { roomId, playerName });
    setMode('multiplayer');
  };

  const makeMove = (row: number, col: number) => {
    if (mode === 'multiplayer') {
      socket?.emit('make-move', { roomId, row, col });
    } else if (mode === 'ai' && !aiWinner && aiTurn === 'X') {
      if (aiBoard[row][col]) return;
      
      const newBoard = aiBoard.map(r => [...r]);
      newBoard[row][col] = 'X';
      setAiBoard(newBoard);
      
      if (checkWin(newBoard, row, col, 'X')) {
        setAiWinner('X');
      } else {
        setAiTurn('O');
      }
    }
  };

  // AI Logic
  useEffect(() => {
    if (mode === 'ai' && aiTurn === 'O' && !aiWinner) {
      const timer = setTimeout(() => {
        const move = getBestMove(aiBoard, 'O');
        if (move) {
          const newBoard = aiBoard.map(r => [...r]);
          newBoard[move.row][move.col] = 'O';
          setAiBoard(newBoard);
          if (checkWin(newBoard, move.row, move.col, 'O')) {
            setAiWinner('O');
          } else {
            setAiTurn('X');
          }
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [aiTurn, aiBoard, aiWinner, mode]);

  const checkWin = (board: (Symbol | null)[][], row: number, col: number, symbol: Symbol) => {
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (const [dr, dc] of directions) {
      let count = 1;
      for (let i = 1; i < 5; i++) {
        const r = row + dr * i, c = col + dc * i;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === symbol) count++;
        else break;
      }
      for (let i = 1; i < 5; i++) {
        const r = row - dr * i, c = col - dc * i;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === symbol) count++;
        else break;
      }
      if (count >= 5) return true;
    }
    return false;
  };

  const getBestMove = (board: (Symbol | null)[][], symbol: Symbol) => {
    const opponent = symbol === 'X' ? 'O' : 'X';
    let bestScore = -Infinity;
    let move = null;

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c] === null) {
          let hasNeighbor = false;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc]) {
                hasNeighbor = true;
                break;
              }
            }
            if (hasNeighbor) break;
          }
          if (!hasNeighbor && board.flat().some(x => x !== null)) continue;

          const score = evaluateMove(board, r, c, symbol) + evaluateMove(board, r, c, opponent) * 1.1;
          if (score > bestScore) {
            bestScore = score;
            move = { row: r, col: c };
          }
        }
      }
    }
    return move || { row: Math.floor(BOARD_SIZE/2), col: Math.floor(BOARD_SIZE/2) };
  };

  const evaluateMove = (board: (Symbol | null)[][], row: number, col: number, symbol: Symbol) => {
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
    let totalScore = 0;
    for (const [dr, dc] of directions) {
      let count = 1;
      let blocked = 0;
      for (let i = 1; i < 5; i++) {
        const r = row + dr * i, c = col + dc * i;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
          if (board[r][c] === symbol) count++;
          else if (board[r][c] !== null) { blocked++; break; }
          else break;
        } else { blocked++; break; }
      }
      for (let i = 1; i < 5; i++) {
        const r = row - dr * i, c = col - dc * i;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
          if (board[r][c] === symbol) count++;
          else if (board[r][c] !== null) { blocked++; break; }
          else break;
        } else { blocked++; break; }
      }
      
      if (count >= 5) totalScore += 100000;
      else if (count === 4) totalScore += blocked === 0 ? 10000 : (blocked === 1 ? 1000 : 0);
      else if (count === 3) totalScore += blocked === 0 ? 1000 : (blocked === 1 ? 100 : 0);
      else if (count === 2) totalScore += blocked === 0 ? 100 : (blocked === 1 ? 10 : 0);
    }
    return totalScore;
  };

  const resetAiGame = () => {
    setAiBoard(Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null)));
    setAiTurn('X');
    setAiWinner(null);
  };

  const resetMultiplayerGame = () => {
    socket?.emit('reset-game', roomId);
  };

  const renderBoard = (board: (Symbol | null)[][], winner: Symbol | null, turn: Symbol) => (
    <div className="grid grid-cols-15 gap-0 border border-zinc-800 bg-zinc-900 shadow-2xl rounded-sm overflow-hidden w-fit mx-auto">
      {board.map((row, rIdx) => 
        row.map((cell, cIdx) => (
          <button
            key={`${rIdx}-${cIdx}`}
            onClick={() => makeMove(rIdx, cIdx)}
            disabled={!!winner || (mode === 'multiplayer' && turn !== gameState?.players.find(p => p.id === socket?.id)?.symbol)}
            className={`w-6 h-6 sm:w-8 sm:h-8 border border-zinc-800 flex items-center justify-center text-sm sm:text-lg font-bold transition-all duration-200
              ${!cell && !winner ? 'hover:bg-zinc-800 cursor-pointer' : 'cursor-default'}
              ${cell === 'X' ? 'text-emerald-400' : 'text-rose-400'}
            `}
          >
            {cell && (
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              >
                {cell}
              </motion.span>
            )}
          </button>
        ))
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30">
      <AnimatePresence mode="wait">
        {mode === 'lobby' ? (
          <motion.div
            key="lobby"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-md mx-auto pt-20 px-6"
          >
            <div className="text-center mb-12">
              <h1 className="text-6xl font-black tracking-tighter italic text-emerald-500 mb-2">CARO</h1>
              <p className="text-zinc-500 uppercase tracking-widest text-xs font-bold">Multiplayer & AI Strategy</p>
            </div>

            <div className="space-y-8">
              <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800 shadow-xl">
                <div className="flex items-center gap-2 mb-4 text-emerald-400">
                  <Users size={20} />
                  <h2 className="font-bold uppercase text-sm tracking-wider">Chơi Nhiều Người</h2>
                </div>
                <div className="space-y-4">
                  <input
                    type="text"
                    placeholder="Tên của bạn"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                  <input
                    type="text"
                    placeholder="Mã phòng"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                  <button
                    onClick={joinRoom}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2"
                  >
                    Tham gia / Tạo phòng
                  </button>
                </div>
              </div>

              <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800 shadow-xl">
                <div className="flex items-center gap-2 mb-4 text-rose-400">
                  <Cpu size={20} />
                  <h2 className="font-bold uppercase text-sm tracking-wider">Chơi Với Máy</h2>
                </div>
                <button
                  onClick={() => setMode('ai')}
                  className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  Bắt đầu ngay
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="game"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="max-w-4xl mx-auto py-8 px-4"
          >
            <div className="flex flex-col md:flex-row gap-8 items-start">
              <div className="w-full md:w-64 space-y-6 order-2 md:order-1">
                <button
                  onClick={() => {
                    setMode('lobby');
                    setGameState(null);
                    resetAiGame();
                  }}
                  className="flex items-center gap-2 text-zinc-500 hover:text-zinc-100 transition-colors font-bold uppercase text-xs tracking-widest"
                >
                  <ArrowLeft size={16} /> Quay lại sảnh
                </button>

                <div className="bg-zinc-900 p-5 rounded-2xl border border-zinc-800">
                  <h3 className="text-zinc-500 uppercase text-[10px] font-black tracking-[0.2em] mb-4">Trạng thái</h3>
                  
                  {mode === 'multiplayer' ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-400">Phòng:</span>
                        <span className="text-xs font-mono bg-zinc-800 px-2 py-1 rounded">{roomId}</span>
                      </div>
                      <div className="space-y-2">
                        {gameState?.players.map((p) => (
                          <div key={p.id} className={`flex items-center justify-between p-2 rounded-lg border ${p.symbol === gameState.turn ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-transparent'}`}>
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${p.symbol === 'X' ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                              <span className="text-sm font-medium truncate max-w-[100px]">{p.name}</span>
                            </div>
                            <span className="text-xs font-bold opacity-50">{p.symbol}</span>
                          </div>
                        ))}
                        {gameState?.players.length === 1 && (
                          <div className="text-[10px] text-zinc-500 animate-pulse italic">Đang chờ người chơi thứ 2...</div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between p-2 rounded-lg border border-emerald-500/50 bg-emerald-500/5">
                        <div className="flex items-center gap-2">
                          <User size={14} className="text-emerald-400" />
                          <span className="text-sm font-medium">Bạn (X)</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-lg border border-rose-500/50 bg-rose-500/5">
                        <div className="flex items-center gap-2">
                          <Cpu size={14} className="text-rose-400" />
                          <span className="text-sm font-medium">Máy (O)</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    onClick={mode === 'ai' ? resetAiGame : resetMultiplayerGame}
                    className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-all"
                  >
                    <RotateCcw size={16} /> Chơi lại
                  </button>
                </div>
              </div>

              <div className="flex-1 order-1 md:order-2">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-black tracking-tight">
                      {mode === 'ai' ? (
                        aiWinner ? (
                          <span className="text-emerald-400 flex items-center gap-2">
                            <Trophy size={24} /> {aiWinner === 'X' ? 'Bạn thắng!' : 'Máy thắng!'}
                          </span>
                        ) : (
                          <span>Lượt: <span className={aiTurn === 'X' ? 'text-emerald-400' : 'text-rose-400'}>{aiTurn === 'X' ? 'Bạn' : 'Máy'}</span></span>
                        )
                      ) : (
                        gameState?.winner ? (
                          <span className="text-emerald-400 flex items-center gap-2">
                            <Trophy size={24} /> {gameState.players.find(p => p.symbol === gameState.winner)?.name} thắng!
                          </span>
                        ) : (
                          <span>Lượt: <span className={gameState?.turn === 'X' ? 'text-emerald-400' : 'text-rose-400'}>{gameState?.turn}</span></span>
                        )
                      )}
                    </h2>
                  </div>
                </div>

                <div className="relative group">
                  <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500/20 to-rose-500/20 rounded-lg blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200"></div>
                  <div className="relative">
                    {mode === 'ai' ? renderBoard(aiBoard, aiWinner, aiTurn) : (gameState && renderBoard(gameState.board, gameState.winner, gameState.turn))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .grid-cols-15 { grid-template-columns: repeat(15, minmax(0, 1fr)); }
      `}</style>
    </div>
  );
}
