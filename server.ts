import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface WhisperFlowConfigMsg {
  type: 'config';
  languages: string[];
  dictionary_context: string[];
  simulateLatencyMs?: number;
}

interface WhisperFlowAudioMsg {
  type: 'audio_frame';
  transcriptHint?: string;
  energyDb?: number;
  simulateLatencyMs?: number;
}

type WhisperFlowInbound = WhisperFlowConfigMsg | WhisperFlowAudioMsg;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasWhisperKey = Boolean(
      process.env.WHISPER_FLOW_API_KEY &&
      process.env.WHISPER_FLOW_API_KEY !== 'MY_WHISPER_FLOW_API_KEY'
    );
    res.json({
      status: 'ok',
      service: 'CounterVoice Operations Server',
      whisperFlowMode: hasWhisperKey ? 'production-ws' : 'local-ws-simulator',
      upiVpa: process.env.CAFE_UPI_VPA || 'countervoice@okicici',
      cafeName: process.env.CAFE_NAME || 'ChaiTapri Cafe',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/upi/webhook', (req: Request, res: Response) => {
    const body = req.body as {
      ticketId?: string;
      splitIndex?: number;
      amount?: number;
      provider?: 'GPay' | 'PhonePe';
    };

    if (!body?.ticketId || typeof body.amount !== 'number' || body.amount <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid UPI webhook payload' });
      return;
    }

    const provider = body.provider === 'PhonePe' ? 'PhonePe' : 'GPay';
    const utr = `${provider === 'GPay' ? 'GP' : 'PP'}${Date.now().toString().slice(-8)}`;

    res.json({
      ok: true,
      simulated: true,
      ticketId: body.ticketId,
      splitIndex: body.splitIndex ?? 0,
      amount: body.amount,
      provider,
      status: 'PAID',
      utr,
      settledAt: new Date().toISOString(),
    });
  });

  app.post('/api/kot/sync', (req: Request, res: Response) => {
    const body = req.body as { ticketIds?: string[] };
    const ticketIds = Array.isArray(body?.ticketIds) ? body.ticketIds : [];
    res.json({
      ok: true,
      syncedIds: ticketIds,
      syncedCount: ticketIds.length,
      syncedAt: new Date().toISOString(),
    });
  });

  const server = http.createServer(app);

  // Whisper Flow Streaming WebSocket Endpoint (/ws/whisper-flow)
  const wss = new WebSocketServer({ server, path: '/ws/whisper-flow' });

  wss.on('connection', (ws: WebSocket) => {
    let activeLanguages = ['hi', 'en'];
    let dictionaryContext: string[] = [];
    let configuredLatencyMs = 210;

    ws.send(
      JSON.stringify({
        type: 'ready',
        engine: 'WhisperFlowWS',
        languages: activeLanguages,
        mode: 'simulated-stream',
        timestamp: Date.now(),
      })
    );

    ws.on('message', (raw: Buffer) => {
      try {
        const msg = JSON.parse(raw.toString()) as WhisperFlowInbound;
        if (msg.type === 'config') {
          activeLanguages = Array.isArray(msg.languages) ? msg.languages : ['hi', 'en'];
          dictionaryContext = Array.isArray(msg.dictionary_context) ? msg.dictionary_context : [];
          if (typeof msg.simulateLatencyMs === 'number') {
            configuredLatencyMs = msg.simulateLatencyMs;
          }
          ws.send(
            JSON.stringify({
              type: 'config_ack',
              languages: activeLanguages,
              dictionaryCount: dictionaryContext.length,
            })
          );
          return;
        }

        if (msg.type === 'audio_frame') {
          const started = Date.now();
          const delayMs = typeof msg.simulateLatencyMs === 'number'
            ? msg.simulateLatencyMs
            : configuredLatencyMs;

          // Emit partial streaming hypothesis immediately if latency is healthy
          if (delayMs <= 1500 && msg.transcriptHint) {
            const words = msg.transcriptHint.split(' ');
            const partial = words.slice(0, Math.max(2, Math.floor(words.length / 2))).join(' ');
            setTimeout(() => {
              if (ws.readyState === ws.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'transcript_partial',
                    transcript: partial,
                    languages: activeLanguages,
                  })
                );
              }
            }, Math.min(90, delayMs));
          }

          setTimeout(() => {
            if (ws.readyState === ws.OPEN) {
              const latencyMs = Date.now() - started;
              ws.send(
                JSON.stringify({
                  type: 'transcript_final',
                  engine: 'WhisperFlowWS',
                  languages: activeLanguages,
                  dictionaryCount: dictionaryContext.length,
                  transcript: msg.transcriptHint || '',
                  latencyMs,
                  confidence: msg.transcriptHint?.includes('ya') || msg.transcriptHint?.includes('?') ? 0.62 : 0.94,
                })
              );
            }
          }, delayMs);
        }
      } catch {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid WS frame' }));
        }
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CounterVoice server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CounterVoice server:', err);
  process.exit(1);
});
