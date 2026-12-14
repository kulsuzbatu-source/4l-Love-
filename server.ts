import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const CATEGORY_PROMPTS: Record<string, string> = {
  jealousy:
    'İki çiftin birlikte oynadığı eğlenceli ama hafif kıskançlık uyandıran, samimi bir Türkçe ilişki sorusu üret. Tek cümle veya iki kısa cümle olsun, emojiler kullanma, sadece soruyu yaz.',
  embarrass:
    'İki çiftin birlikte oynadığı komik, utandırıcı ve kahkaha attıran bir Türkçe anı/itiraf sorusu üret. Tek cümle veya iki kısa cümle olsun, emojiler kullanma, sadece soruyu yaz.',
  deep:
    'İki çiftin birbirini daha derin tanımasını sağlayan, yüzleşme ve samimiyet odaklı bir Türkçe ilişki sorusu üret. Tek cümle veya iki kısa cümle olsun, emojiler kullanma, sadece soruyu yaz.',
};

interface PeerConnectionRecord {
  clientId: string;
  profileId: string;
  micEnabled: boolean;
  camEnabled: boolean;
  ws: WebSocket;
  isAlive: boolean;
}

interface RoomRuntime {
  peers: Map<string, PeerConnectionRecord>;
  state: unknown | null;
  cleanupTimer: NodeJS.Timeout | null;
}

function sanitizeRoomId(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const cleaned = str.replace(/[^a-z0-9_-]/g, '-').slice(0, 64);
  return cleaned || 'dortlu-default';
}

function serializePeers(room: RoomRuntime) {
  return Array.from(room.peers.values()).map((p) => ({
    clientId: p.clientId,
    profileId: p.profileId,
    micEnabled: p.micEnabled,
    camEnabled: p.camEnabled,
  }));
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/rtc-config', (_req, res) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      {
        urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
          'stun:stun2.l.google.com:19302',
        ],
      },
    ];
    const turnUrl = process.env.TURN_URL?.trim();
    if (turnUrl) {
      iceServers.push({
        urls: turnUrl,
        ...(process.env.TURN_USERNAME ? { username: process.env.TURN_USERNAME } : {}),
        ...(process.env.TURN_CREDENTIAL ? { credential: process.env.TURN_CREDENTIAL } : {}),
      });
    }
    res.json({ iceServers });
  });

  app.post('/api/game/question', async (req, res) => {
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category : 'jealousy';
    const category = categoryRaw in CATEGORY_PROMPTS ? categoryRaw : 'jealousy';
    const previousQuestion = typeof req.body?.previousQuestion === 'string' ? req.body.previousQuestion.trim() : '';

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY yapılandırılmamış. Lütfen Settings > Secrets üzerinden API anahtarı ekleyin.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = previousQuestion
        ? `${CATEGORY_PROMPTS[category]} Önceki sorudan farklı olsun: "${previousQuestion}"`
        : CATEGORY_PROMPTS[category];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Sen Dörtlü Love uygulaması için iki çiftin birlikte oynadığı eğlenceli, zekice ve doğal Türkçe parti soruları üreten bir oyun moderatörüsün. Sadece sorunun metnini döndür.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const question = (response.text ?? '').trim().replace(/^["']|["']$/g, '');
      if (!question) {
        res.status(502).json({ error: 'Yapay zeka boş yanıt döndürdü.' });
        return;
      }

      res.json({ question });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen sunucu hatası';
      res.status(502).json({ error: `Yapay zeka sorusu alınamadı: ${message}` });
    }
  });

  // Real-time WebSocket signaling + presence + auto-cleanup server on /ws/room
  const rooms = new Map<string, RoomRuntime>();
  const wss = new WebSocketServer({ noServer: true });

  const getOrCreateRoom = (roomId: string): RoomRuntime => {
    let room = rooms.get(roomId);
    if (!room) {
      room = { peers: new Map(), state: null, cleanupTimer: null };
      rooms.set(roomId, room);
    }
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    return room;
  };

  const broadcastToRoom = (room: RoomRuntime, message: unknown, excludeClientId?: string) => {
    const encoded = JSON.stringify(message);
    for (const peer of room.peers.values()) {
      if (excludeClientId && peer.clientId === excludeClientId) continue;
      if (peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(encoded);
      }
    }
  };

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/ws/room', 'http://localhost');
    const roomId = sanitizeRoomId(reqUrl.searchParams.get('roomId'));
    const clientId =
      (reqUrl.searchParams.get('clientId') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) ||
      `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const initialProfileId = reqUrl.searchParams.get('profileId') || '';

    const room = getOrCreateRoom(roomId);
    const peerRecord: PeerConnectionRecord = {
      clientId,
      profileId: initialProfileId,
      micEnabled: true,
      camEnabled: false,
      ws,
      isAlive: true,
    };
    room.peers.set(clientId, peerRecord);

    ws.send(
      JSON.stringify({
        type: 'room:welcome',
        clientId,
        roomId,
        peers: serializePeers(room),
        state: room.state,
      })
    );

    broadcastToRoom(
      room,
      {
        type: 'peer:joined',
        clientId,
        profileId: peerRecord.profileId,
        peers: serializePeers(room),
      },
      clientId
    );

    ws.on('pong', () => {
      peerRecord.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      if (!type) return;

      if (type === 'ping') {
        peerRecord.isAlive = true;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
        return;
      }

      if (type === 'presence:update') {
        if (typeof msg.profileId === 'string') {
          peerRecord.profileId = msg.profileId.slice(0, 8);
        }
        if (typeof msg.micEnabled === 'boolean') {
          peerRecord.micEnabled = msg.micEnabled;
        }
        if (typeof msg.camEnabled === 'boolean') {
          peerRecord.camEnabled = msg.camEnabled;
        }
        broadcastToRoom(room, {
          type: 'presence:sync',
          peers: serializePeers(room),
        });
        return;
      }

      if (type === 'state:update' && msg.payload) {
        room.state = msg.payload;
        broadcastToRoom(
          room,
          {
            type: 'state:update',
            payload: msg.payload,
          },
          clientId
        );
        return;
      }

      if (type === 'nudge' || type === 'emoji') {
        broadcastToRoom(
          room,
          {
            ...msg,
            fromClientId: clientId,
          },
          clientId
        );
        return;
      }

      if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
        const toClientId = typeof msg.toClientId === 'string' ? msg.toClientId : '';
        const target = room.peers.get(toClientId);
        if (target && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(
            JSON.stringify({
              ...msg,
              fromClientId: clientId,
              fromProfileId: peerRecord.profileId,
            })
          );
        }
      }
    });

    ws.on('close', () => {
      room.peers.delete(clientId);
      broadcastToRoom(room, {
        type: 'peer:left',
        clientId,
        profileId: peerRecord.profileId,
        peers: serializePeers(room),
      });
      if (room.peers.size === 0) {
        room.cleanupTimer = setTimeout(() => {
          const latest = rooms.get(roomId);
          if (latest && latest.peers.size === 0) {
            rooms.delete(roomId);
          }
        }, 10 * 60 * 1000);
      }
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const room of rooms.values()) {
      for (const peer of room.peers.values()) {
        if (!peer.isAlive) {
          peer.ws.terminate();
          continue;
        }
        peer.isAlive = false;
        if (peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.ping();
        }
      }
    }
  }, 20000);

  httpServer.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  httpServer.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/room') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Dörtlü Love server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
