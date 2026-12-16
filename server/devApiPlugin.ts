import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { aggregateDailyPasswords, fetchCoolxiMarketPrices } from '../shared/dataAggregator';
import { loadLocalEnvFiles } from '../shared/envLoader';
import { isTokenPlanApiKey } from '../shared/qwenProfile';
import {
  callHy4FlashChat,
  callHy4FlashChatStream,
  callMinimaxTts,
  callMinimaxTtsStream,
  callQwenAsr,
  callQwenVoiceCustomization,
  callTts,
  callTtsStream,
} from '../shared/aiClient';

async function readJsonBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

/**
 * Vite dev middleware mirroring Electron IPC endpoints so browser preview mode
 * has zero-CORS access to upstream password APIs, Hy4 flash (sync + SSE streaming), Qwen TTS, and Qwen ASR.
 */
export function hackclawDevApiPlugin(): Plugin {
  return {
    name: 'hackclaw-dev-api',
    configureServer(server) {
      loadLocalEnvFiles([process.cwd()]);
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          return next();
        }

        try {
          if (req.url === '/api/env-status' && req.method === 'GET') {
            const hasEnvTokenPlanKey = Boolean(
              process.env.TOKEN_PLAN_API_KEY?.trim() || isTokenPlanApiKey(process.env.DASHSCOPE_API_KEY),
            );
            const hasEnvPaygKey = Boolean(
              process.env.DASHSCOPE_API_KEY?.trim() && !isTokenPlanApiKey(process.env.DASHSCOPE_API_KEY),
            );
            return sendJson(res, 200, {
              hasEnvLlmKey: Boolean(
                process.env.TOKENHUB_API_KEY?.trim() || process.env.HY4_API_KEY?.trim(),
              ),
              hasEnvDashscopeKey: hasEnvTokenPlanKey || hasEnvPaygKey,
              hasEnvTokenPlanKey,
              hasEnvPaygKey,
              hasEnvMinimaxKey: Boolean(process.env.MINIMAX_API_KEY?.trim()),
            });
          }

          if (req.url === '/api/passwords' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await aggregateDailyPasswords(body || {});
            return sendJson(res, 200, result);
          }

          if (req.url === '/api/market' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await fetchCoolxiMarketPrices(body?.coolxiBaseUrl || '');
            return sendJson(res, 200, { items: result });
          }

          if (req.url === '/api/chat' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await callHy4FlashChat(body);
            return sendJson(res, 200, result);
          }

          if (req.url === '/api/chat-stream' && req.method === 'POST') {
            const body = await readJsonBody(req);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.flushHeaders();

            const abortController = new AbortController();
            const onClose = () => {
              if (!res.writableEnded) {
                abortController.abort();
              }
            };
            res.on('close', onClose);
            try {
              await callHy4FlashChatStream(
                body,
                (ev) => {
                  if (ev.type === 'done' && !ev.ok && ev.error !== 'ABORTED') {
                    console.error('[hackclaw-api] /api/chat-stream failed:', ev.error);
                  }
                  if (!res.writableEnded) {
                    res.write(`data: ${JSON.stringify(ev)}\n\n`);
                  }
                },
                abortController.signal,
              );
            } finally {
              res.off('close', onClose);
            }

            if (!res.writableEnded) {
              res.end();
            }
            return;
          }

          if (req.url === '/api/tts' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await callTts(body);
            if (!result.ok) {
              console.error('[hackclaw-api] /api/tts failed:', result.error);
            }
            return sendJson(res, 200, result);
          }

          if (req.url === '/api/tts-stream' && req.method === 'POST') {
            const body = await readJsonBody(req);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.flushHeaders();

            const abortController = new AbortController();
            const onClose = () => {
              if (!res.writableEnded) {
                abortController.abort();
              }
            };
            res.on('close', onClose);
            try {
              await callTtsStream(
                body,
                (ev) => {
                  if (ev.type === 'done' && !ev.ok && ev.error !== 'ABORTED') {
                    console.error('[hackclaw-api] /api/tts-stream failed:', ev.error);
                  }
                  if (!res.writableEnded) {
                    res.write(`data: ${JSON.stringify(ev)}\n\n`);
                  }
                },
                abortController.signal,
              );
            } finally {
              res.off('close', onClose);
            }

            if (!res.writableEnded) {
              res.end();
            }
            return;
          }

          if (req.url === '/api/minimax-tts' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await callMinimaxTts(body);
            if (!result.ok) {
              console.error('[hackclaw-api] /api/minimax-tts failed:', result.error);
            }
            return sendJson(res, 200, result);
          }

          if (req.url === '/api/minimax-tts-stream' && req.method === 'POST') {
            const body = await readJsonBody(req);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.flushHeaders();

            const abortController = new AbortController();
            const onClose = () => {
              if (!res.writableEnded) {
                abortController.abort();
              }
            };
            res.on('close', onClose);
            try {
              await callMinimaxTtsStream(
                body,
                (ev) => {
                  if (ev.type === 'done' && !ev.ok && ev.error !== 'ABORTED') {
                    console.error('[hackclaw-api] /api/minimax-tts-stream failed:', ev.error);
                  }
                  if (!res.writableEnded) {
                    res.write(`data: ${JSON.stringify(ev)}\n\n`);
                  }
                },
                abortController.signal,
              );
            } finally {
              res.off('close', onClose);
            }

            if (!res.writableEnded) {
              res.end();
            }
            return;
          }

          if (req.url === '/api/asr' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await callQwenAsr(body);
            return sendJson(res, 200, result);
          }

          if (req.url === '/api/voice-custom' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const result = await callQwenVoiceCustomization(body);
            if (!result.ok) {
              console.error('[hackclaw-api] /api/voice-custom failed:', result.error);
            }
            return sendJson(res, 200, result);
          }

          return sendJson(res, 404, { ok: false, error: 'Unknown API route' });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error('[hackclaw-api] middleware exception:', req.url, message);
          if (!res.headersSent) {
            return sendJson(res, 500, { ok: false, error: message });
          }
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'done', ok: false, error: message })}\n\n`);
            res.end();
          }
        }
      });
    },
  };
}
