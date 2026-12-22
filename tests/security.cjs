// Runs the actual route code against an in-memory database. Never calls a live service.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { NextRequest } = require('next/server');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
process.env.LEADS_AUTH_SECRET = crypto.randomBytes(32).toString('hex');
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
// Any database access is recorded. Rejected requests must never get this far.
let calls = [];
const db = { from(table) { calls.push(table); throw new Error('Test database: no live access'); } };
const cache = {};
function load(file) {
  file = path.resolve(root, file);
  if (cache[file]) return cache[file].exports;
  const module = { exports: {} }; cache[file] = module;
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const localRequire = name => {
    if (name === '@supabase/supabase-js') return { createClient: () => db };
    if (name.startsWith('@/') || name.startsWith('.')) {
      let resolved = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
      return load(resolved.endsWith('.ts') ? resolved : resolved + '.ts');
    }
    return require(name);
  };
  vm.runInThisContext('(function(require,module,exports){' + source + '\n})', { filename: file })(localRequire, module, module.exports);
  return module.exports;
}
let nextIp = 1;
const request = (method, body, cookie) => new NextRequest('https://test.invalid/api?email=someone@example.invalid', {
  method, headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `192.0.2.${nextIp++}`, ...(cookie ? { cookie } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});
function sign(payload, secret = process.env.LEADS_AUTH_SECRET) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return data + '.' + crypto.createHmac('sha256', secret).update(data).digest('base64url');
}
const routesUnder = dir => fs.readdirSync(path.join(root, dir), { recursive: true })
  .filter(f => path.basename(f) === 'route.ts').map(f => path.join(dir, f)).sort();
const METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'];
(async () => {
  let passed = 0;
  const check = async (name, fn) => { await fn(); console.log('PASS', name); passed++; };
  const auth = load('app/api/leads/auth/route.ts');
  const leads = load('app/api/leads/verify/route.ts');
  const admin = { typ: 'leads', role: 'admin', email: 'admin@example.invalid', exp: Date.now() + 60000 };
  const good = sign(admin);
  const badTokens = {
    'no token': null,
    'team role': sign({ ...admin, role: 'team' }),
    'unknown role': sign({ ...admin, role: 'unknown' }),
    'member token': sign({ ...admin, typ: 'member' }),
    'untyped token': sign({ ...admin, typ: undefined }),
    'expired': sign({ ...admin, exp: Date.now() - 1 }),
    'no expiry': sign({ ...admin, exp: undefined }),
    'signed with another secret': sign(admin, 'another-secret'),
    'extra segment': good + '.extra',
    'tampered signature': good.slice(0, -3) + (good.endsWith('xxx') ? 'yyy' : 'xxx'),
  };
  await check('Only a valid admin token is accepted', async () => {
    assert.equal(leads.verifyToken(good)?.role, 'admin');
    for (const [name, token] of Object.entries(badTokens)) if (token) assert.equal(leads.verifyToken(token), null, name);
  });
  // Found on disk, so a new admin route is covered the day it is added.
  // Public by design: signing in and out, and checking your own session.
  const open = ['app/api/leads/auth/route.ts', 'app/api/leads/verify/route.ts'];
  const routes = [...routesUnder('app/api/admin'), ...routesUnder('app/api/leads')].filter(f => !open.includes(f));
  assert.ok(routes.length >= 8, 'admin routes not found');
  await check(`All ${routes.length} admin and leads APIs refuse everyone but the founder, before touching the database`, async () => {
    for (const file of routes) {
      const route = load(file);
      const methods = METHODS.filter(m => typeof route[m] === 'function');
      assert.ok(methods.length, file + ' has no handlers');
      for (const method of methods) for (const [name, token] of Object.entries(badTokens)) {
        calls = [];
        const body = method === 'GET' ? null : { id: 'x', email: 'someone@example.invalid' };
        const r = await route[method](request(method, body, token ? 'fw_leads_token=' + token : null), { params: Promise.resolve({}) });
        assert.equal(r.status, 401, `${method} ${file} with ${name}`);
        assert.deepEqual(calls, [], `${method} ${file} read the database with ${name}`);
      }
    }
  });
  await check('Wrong passwords and the retired team login are refused', async () => {
    process.env.LEADS_PASSWORD = 'correct-test-password';
    process.env.TEAM_EMAIL = 'team@example.invalid'; process.env.TEAM_PASSWORD = 'team-test-password';
    assert.equal(auth.resolveRole('team@example.invalid', 'team-test-password'), null);
    assert.equal(auth.resolveRole('admin@example.invalid', 'correct-test-password'), null);
    const r = await auth.POST(request('POST', { email: 'admin@example.invalid', password: 'wrong' }));
    assert.equal(r.status, 401); assert.equal(r.headers.get('set-cookie'), null);
  });
  await check('Admin logout expires its HttpOnly cookie on the server', async () => {
    const r = await auth.DELETE();
    const cookie = r.headers.get('set-cookie');
    assert.match(cookie, /fw_leads_token=;/); assert.match(cookie, /Max-Age=0/i); assert.match(cookie, /HttpOnly/i);
  });
  console.log(`${passed} security regression tests passed`);
})().catch(error => { console.error(error); process.exitCode = 1; });
