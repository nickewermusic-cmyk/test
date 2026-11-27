// Black list: comparación de nombres tolerante a variaciones + acceso a la lista compartida.

// ---------- normalización ----------
const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'mx', 'mstr', 'master', 'dr', 'sr', 'sra', 'srta', 'sres', 'don', 'dona', 'dna', 'herr', 'frau', 'mme', 'mlle', 'sig', 'sigra', 'prof']);
const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'da', 'das', 'do', 'dos', 'di', 'du', 'van', 'von', 'der', 'den', 'ter', 'le', 'el', 'y', 'e', 'i', 'bin', 'ben', 'ibn', 'al', 'st', 'mc', 'mac']);
const SPECIAL = { 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i' };

// Variantes y diminutivos frecuentes (cada grupo cuenta como el mismo nombre)
const GROUPS = [
  'alejandro alex alexander alexandre alessandro aleksandr sasha sacha xander',
  'alejandra alexandra alessandra alex sasha',
  'francisco fran paco pancho curro fco frank franco francesco francois franz',
  'francisca paqui paca fran',
  'jose pepe jose pep josep joseph joe giuseppe beppe jo',
  'josefa pepa josefina fina',
  'maria ma mari marie mary mariya marija',
  'guillermo guille willy william will bill billy liam wilhelm guilherme guglielmo',
  'roberto robert rob bob bobby robbie robin',
  'ricardo richard rick ricky dick riccardo',
  'manuel manu manolo emmanuel emanuel manoel',
  'antonio antonia toni tony tonio anton antoine anthony antoni',
  'jesus chuy chus',
  'ignacio nacho inaki ignazio',
  'enrique quique kike henry harry enrico heinrich henri',
  'eduardo edu ed eddie edward edoardo',
  'fernando fer nando ferdinand',
  'gonzalo gonza',
  'santiago santi tiago iago jacobo jaime james jim jimmy jacques giacomo',
  'juan juanjo john johnny jon jean johann johannes giovanni joao jan sean',
  'juana jane jana joan joanna giovanna',
  'pedro peter pete pierre pietro piotr petr',
  'pablo paul paolo pau pavel',
  'miguel mike michael mick mikel michel michele mikhail',
  'luis lucho louis luigi lewis ludwig',
  'carlos carl charles charlie karl carlo karol',
  'daniel dani dan danny',
  'david dave davide',
  'nicolas nico nick nicholas nicola nikolai klaus',
  'andres andreas andrew andy andrea andrei',
  'jorge george georg giorgio yuri jurgen',
  'cristina cris kristina christina tina',
  'cristian cris christian kristian',
  'elizabeth elisabeth isabel isabella isabelle eli liz lisa beth betty elisa',
  'margarita marga margaret maggie meg peggy margherita',
  'catalina cata catherine katherine kate katie kathy caterina ekaterina katya',
  'teresa tere theresa terry',
  'dolores lola',
  'concepcion concha conchi',
  'rosario charo',
  'mercedes merche',
  'pilar pili',
  'consuelo chelo',
  'mohammed mohamed muhammad mohammad muhammed mohamad mehmet mohd md',
  'ahmed ahmad ahmet',
  'yusuf youssef yousef joseph',
  'ibrahim abraham',
  'aleksei alexei alexey',
  'dmitri dmitry dimitri dima',
  'nikolai nikolay kolya',
  'ekaterina katya katia',
  'anastasia nastya',
  'yevgeny evgeny eugene evgeni zhenya',
];
const NICK = new Map();
for (const g of GROUPS) { const ws = g.split(' '); for (const w of ws) { if (!NICK.has(w)) NICK.set(w, new Set()); ws.forEach(x => NICK.get(w).add(x)); } }

export function nameTokens(s) {
  let t = String(s || '').toLowerCase().replace(/[ßæœøłđðþı]/g, c => SPECIAL[c]);
  t = t.normalize('NFD').replace(/\p{M}/gu, '');
  t = t.replace(/[’'`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!t) return [];
  const raw = t.split(' ');
  const out = raw.filter(w => !TITLES.has(w) && !/^\d+$/.test(w));
  const core = out.filter(w => !PARTICLES.has(w));
  return core.length >= 1 ? core : out;
}

// esqueleto fonético simple (Mohammed/Mohamed, Jonhson/Johnson, Ksenia/Xenia, Yulia/Julia…)
function skel(w) {
  return w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck|q|c(?=[aou])|kh/g, 'k').replace(/c(?=[ei])|z/g, 's')
    .replace(/x/g, 'ks').replace(/w/g, 'v').replace(/y/g, 'i').replace(/j/g, 'i').replace(/ou/g, 'u')
    .replace(/(?!^)h/g, '').replace(/^h/, '').replace(/(.)\1+/g, '$1');
}

function dl(a, b) { // Damerau-Levenshtein (transposiciones adyacentes)
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 9;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}

// 3 = igual · 2.5 = diminutivo/variante · 2 = suena igual o abreviatura · 1.5 = errata · 1 = inicial · 0 = distinto
function tokScore(a, b) {
  if (a === b) return 3;
  if (NICK.has(a) && NICK.get(a).has(b)) return 2.5;
  if (a.length === 1 || b.length === 1) return (a[0] === b[0]) ? 1 : 0;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (l === s + 'a' || l === s + 'o' || l === s + 'e') return 0;                // Juan / Juana, Mario / Maria: otra persona
  if (s.length >= 3 && l.startsWith(s) && l.length - s.length >= 2) return s.length <= 4 ? 2 : 1.5; // Fran / Francisco, Alex / Alexander
  if (s.length >= 4 && l.endsWith(s) && /^(al|el|ul|ad|ab|abd|abu)$/.test(l.slice(0, l.length - s.length))) return 2.5; // Alhassan / Hassan
  if (s.length >= 3 && skel(a) === skel(b)) return 2;                          // Smyth / Smith, Anna / Ana, Mohamed / Mohammed
  const lim = s.length >= 7 ? 2 : s.length >= 5 ? 1 : 0;
  if (lim && dl(a, b) <= lim) return 1.5;
  if (s.length >= 4 && dl(skel(a), skel(b)) <= 1) return 1.5;
  return 0;
}

// une palabras que en un lado van pegadas y en el otro separadas (MARIAJOSE / Maria Jose, Kyunggyun / Kyung Gyun)
function glue(A, B) {
  const out = [];
  for (let j = 0; j < B.length; j++) {
    const w = B[j];
    let done = false;
    for (let i = 0; i < A.length - 1 && !done; i++) {
      if (w === A[i] + A[i + 1]) { out.push(A[i], A[i + 1]); done = true; }
      else if (w === A[i + 1] + A[i]) { out.push(A[i + 1], A[i]); done = true; }
    }
    if (!done && j < B.length - 1 && A.includes(w + B[j + 1])) { out.push(w + B[j + 1]); j++; done = true; }
    if (!done) out.push(w);
  }
  return out;
}

// Compara un nombre de la black list con el de una reserva. Devuelve null o {level, score}
// level: 'exacta' (mismas palabras, en cualquier orden) · 'probable' · 'posible'
export function matchName(blName, resName) {
  const B = nameTokens(blName);
  if (B.length < 2) return null;
  const R = glue(B, nameTokens(resName));
  if (!R.length) return null;
  const pairs = [];
  B.forEach((b, i) => R.forEach((r, j) => { const s = tokScore(b, r); if (s) pairs.push({ i, j, s }); }));
  pairs.sort((x, y) => y.s - x.s);
  const ub = new Set(), ur = new Set(), got = [];
  for (const p of pairs) { if (ub.has(p.i) || ur.has(p.j)) continue; ub.add(p.i); ur.add(p.j); got.push(p.s); }
  const strong = got.filter(s => s >= 1.5).length;
  const initials = got.filter(s => s === 1).length;
  const exact = got.filter(s => s === 3).length;
  const score = got.reduce((a, s) => a + s, 0) / (3 * B.length);
  let level = null;
  if (exact >= B.length) level = 'exacta';
  else if (strong >= 2 && (exact >= 2 || score > 0.8)) level = 'probable';
  else if (strong >= 2 || (exact >= 1 && initials >= 1)) level = 'posible';
  return level ? { level, score } : null;
}

const RANK = { exacta: 3, probable: 2, posible: 1 };

// Busca todas las reservas cargadas contra la lista
// bookings: [{ota, id, name, alt, arrival, status}]
export function scan(entries, bookings) {
  const hits = [];
  for (const bk of bookings) {
    let best = null;
    for (const e of entries) {
      for (const nm of [bk.name, bk.alt].filter(Boolean)) {
        const m = matchName(e.name, nm);
        if (m && (!best || RANK[m.level] > RANK[best.level] || (RANK[m.level] === RANK[best.level] && m.score > best.score))) best = { ...m, entry: e, matched: nm };
      }
    }
    if (best) hits.push({ ...bk, ...best });
  }
  return hits.sort((a, b) => RANK[b.level] - RANK[a.level] || (a.status === 'cancelled') - (b.status === 'cancelled') || (a.arrival || '').localeCompare(b.arrival || ''));
}

// ---------- lista compartida ----------
const API = '/api/blacklist';
export async function loadList() {
  const r = await fetch(API, { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return { entries: j.entries || [], removed: j.removed || [] };
}
async function post(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}
export const addName = name => post({ op: 'add', name }).then(j => j.entry);
export const removeEntry = id => post({ op: 'del', id });
