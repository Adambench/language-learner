// A small helper that runs on your own computer. The phone app sends it a question, and it
// asks Claude using the Claude Code sign-in on this computer (your Claude plan, no API key).
// It is for your own use only: do not share it or its code with other people.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_BODY = 200_000;
const APP_ORIGINS = new Set(['https://localhost', 'http://localhost:5173']);

export function loadToken(dir = join(homedir(), '.config', 'language-learner')) {
  const file = join(dir, 'helper-code');
  try {
    const saved = readFileSync(file, 'utf8').trim();
    if (saved.length >= 24) return saved;
  } catch {}
  const token = randomBytes(24).toString('base64url');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(file, token + '\n', { mode: 0o600 });
  return token;
}

/** One question, answered by Claude with no tools: it can only reply with text. */
export async function* askClaude({ system, turns, signal, model = process.env.MODEL || 'sonnet' }) {
  const { query } = await import('@anthropic-ai/claude-agent-sdk');
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...env } = process.env;
  const last = turns.at(-1).content;
  const prompt = turns.length === 1 ? last : `Our conversation so far:\n\n${turns.slice(0, -1)
    .map((t) => `${t.role === 'user' ? 'Learner' : 'Teacher'}: ${t.content}`)
    .join('\n\n')}\n\nThe learner now says:\n${last}`;
  const abortController = new AbortController();
  signal.addEventListener('abort', () => abortController.abort(), { once: true });
  const stream = query({
    prompt,
    options: {
      model,
      systemPrompt: system,
      tools: [],
      mcpServers: {},
      strictMcpConfig: true,
      settingSources: [],
      persistSession: false,
      includePartialMessages: true,
      maxTurns: 1,
      env: { ...env, ENABLE_CLAUDEAI_MCP_SERVERS: 'false' },
      abortController,
    },
  });
  for await (const m of stream) {
    if (m.type === 'stream_event' && m.event.type === 'content_block_delta' && m.event.delta.type === 'text_delta') {
      yield m.event.delta.text;
    } else if (m.type === 'result' && m.subtype !== 'success') {
      throw new Error(m.errors?.join('; ') || 'Claude could not finish. Your plan limit may be used up for now.');
    } else if (m.type === 'result' && m.is_error) {
      throw new Error(m.result || 'Claude returned an error.');
    }
  }
}

const valid = (b) =>
  b && typeof b.system === 'string' && Array.isArray(b.turns) && b.turns.length > 0 &&
  b.turns.every((t) => (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string') &&
  b.turns.at(-1).role === 'user';

export function helper(token, answer = askClaude) {
  const expected = Buffer.from(`Bearer ${token}`);
  const allowed = (header = '') => {
    const given = Buffer.from(header);
    return given.length === expected.length && timingSafeEqual(given, expected);
  };
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && APP_ORIGINS.has(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('access-control-allow-headers', 'authorization, content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    const send = (status, text) => res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' }).end(text);
    if (req.method === 'OPTIONS') return send(204);
    if (!allowed(req.headers.authorization)) return send(401, 'Wrong code.');
    if (req.method === 'GET' && req.url === '/health') return send(200, 'ok');
    if (req.method !== 'POST' || req.url !== '/ask') return send(404, 'Not found.');

    const gone = new AbortController();
    res.on('close', () => gone.abort());
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) return send(413, 'That is too long. Ask about a shorter part.');
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return send(400, 'Bad request.');
      }
      if (!valid(body)) return send(400, 'Bad request.');
      for await (const text of answer({ system: body.system, turns: body.turns, signal: gone.signal })) {
        if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        res.write(text);
      }
      if (!res.headersSent) return send(502, 'No answer came back.');
      res.end();
    } catch (error) {
      console.error(error);
      if (!res.headersSent) send(502, String(error.message || error).slice(0, 300));
      else res.end(`\n\n(The answer stopped early: ${String(error.message || error).slice(0, 200)})`);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const port = Number(process.env.PORT || 8799);
  const token = loadToken();
  helper(token).listen(port, '127.0.0.1', () => {
    console.log(`Helper is running on port ${port}.\nCode to type into the app (Settings):\n\n  ${token}\n`);
  });
}
