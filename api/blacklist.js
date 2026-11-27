// Black list compartida de Check my Reservations.
// Se guarda en Vercel Blob como un registro de eventos que nunca se borra:
// cada alta o baja es un blob nuevo cuyo nombre lleva el dato
//   bl/<ms>.add.<id>.<nombre en base64url>    alta
//   bl/<ms>.del.<id>.<aleatorio>              baja (alguien la sacó a propósito)
// Así no hay sobrescrituras (ni carreras entre recepcionistas) y la lista
// se reconstruye solo con list(), sin descargar nada.
import { put, list } from '@vercel/blob';

const PREFIX = 'bl/';
const rnd = n => Math.random().toString(36).slice(2, 2 + n).padEnd(n, '0');
const b64 = s => Buffer.from(s, 'utf8').toString('base64url');
const unb64 = s => Buffer.from(s, 'base64url').toString('utf8');
const cleanName = s => String(s || '').normalize('NFC').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();

async function readAll() {
  const events = [];
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of r.blobs) {
      const [ts, op, id, rest] = b.pathname.slice(PREFIX.length).split('.');
      if (!ts || !id) continue;
      events.push({ ts: +ts, op, id, rest });
    }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  events.sort((a, b) => a.ts - b.ts);
  const map = new Map();
  const removed = [];
  for (const e of events) {
    if (e.op === 'add') {
      let name = '';
      try { name = unb64(e.rest || ''); } catch { /* nombre ilegible */ }
      if (name) map.set(e.id, { id: e.id, name, added: e.ts });
    } else if (e.op === 'del' && map.has(e.id)) {
      removed.push({ ...map.get(e.id), removedAt: e.ts });
      map.delete(e.id);
    }
  }
  return { entries: [...map.values()], removed };
}

const put1 = pathname => put(pathname, '1', { access: 'public', addRandomSuffix: false, contentType: 'text/plain' });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.status(200).json(await readAll());
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};
    const now = Date.now();
    if (body.op === 'add') {
      const name = cleanName(body.name);
      if (name.length < 3 || name.length > 120 || !/\p{L}.*\s.*\p{L}/u.test(name)) return res.status(400).json({ error: 'Escribí nombre y apellido (entre 3 y 120 letras).' });
      const id = now.toString(36) + rnd(5);
      await put1(`${PREFIX}${now}.add.${id}.${b64(name)}`);
      return res.status(200).json({ entry: { id, name, added: now } });
    }
    if (body.op === 'del') {
      const id = String(body.id || '');
      if (!/^[a-z0-9]{6,24}$/.test(id)) return res.status(400).json({ error: 'Id inválido' });
      await put1(`${PREFIX}${now}.del.${id}.${rnd(6)}`);
      return res.status(200).json({ ok: true, removedAt: now });
    }
    return res.status(400).json({ error: 'Operación desconocida' });
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo acceder a la black list: ' + (err && err.message || err) });
  }
}
