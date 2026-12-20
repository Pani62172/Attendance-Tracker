import { performance } from 'node:perf_hooks';

const ROW_COUNT = 50_000;
const SUBJECT_COUNT = 5;
const ITERATIONS = 10;

const subjects = Array.from({ length: SUBJECT_COUNT }, (_, idx) => ({
  id: `10000000-0000-0000-0000-00000000000${idx + 1}`,
  target_percentage: idx === 2 ? 80 : 75,
  initial_attended: 0,
  initial_missed: 0,
}));

const today = new Date();
const logs = Array.from({ length: ROW_COUNT }, (_, idx) => {
  const date = new Date(today);
  date.setUTCDate(today.getUTCDate() - (idx % 365));
  const statusMod = idx % 10;
  const status = statusMod < 7 ? 'attended' : statusMod < 9 ? 'missed' : 'cancelled';
  return {
    id: `log-${idx}`,
    user_id: '00000000-0000-0000-0000-00000000b31c',
    subject_id: subjects[idx % SUBJECT_COUNT].id,
    session_date: date.toISOString().slice(0, 10),
    status,
    note: idx % 25 === 0 ? 'Seeded benchmark lecture note' : null,
    created_at: date.toISOString(),
  };
});

function aggregateClientSide(subjectList, logList) {
  return subjectList.map((subject) => {
    let attended = subject.initial_attended;
    let missed = subject.initial_missed;
    let cancelled = 0;

    for (const log of logList) {
      if (log.subject_id !== subject.id) continue;
      if (log.status === 'attended') attended += 1;
      else if (log.status === 'missed') missed += 1;
      else if (log.status === 'cancelled') cancelled += 1;
    }

    const conducted = attended + missed;
    const percentage =
      conducted === 0 ? null : Math.round((attended / conducted) * 10000) / 100;
    return computeMargins({
      subject_id: subject.id,
      attended,
      missed,
      cancelled,
      conducted,
      target_percentage: subject.target_percentage,
      percentage,
    });
  });
}

function computeMargins(agg) {
  const target = agg.target_percentage;
  if (agg.conducted === 0) {
    return { ...agg, standing: 'no_classes', canSkip: 0, mustAttend: 0 };
  }
  if (agg.attended * 100 >= target * agg.conducted) {
    let canSkip = Math.floor((100 * agg.attended - target * agg.conducted) / target);
    while (canSkip > 0 && agg.attended * 100 < target * (agg.conducted + canSkip)) {
      canSkip -= 1;
    }
    return { ...agg, standing: canSkip > 0 ? 'safe' : 'borderline', canSkip, mustAttend: 0 };
  }
  let mustAttend = Math.ceil((target * agg.conducted - 100 * agg.attended) / (100 - target));
  while ((agg.attended + mustAttend) * 100 < target * (agg.conducted + mustAttend)) {
    mustAttend += 1;
  }
  return { ...agg, standing: 'below_target', canSkip: 0, mustAttend };
}

// Measure local JS CPU & payload size
let clientAggMsTotal = 0;
let clientResult;
for (let i = 0; i < ITERATIONS; i += 1) {
  const t0 = performance.now();
  clientResult = aggregateClientSide(subjects, logs);
  clientAggMsTotal += performance.now() - t0;
}

const serverAggregates = clientResult.map((r) => ({
  subject_id: r.subject_id,
  attended: r.attended,
  missed: r.missed,
  cancelled: r.cancelled,
  conducted: r.conducted,
  target_percentage: r.target_percentage,
  percentage: r.percentage,
}));

let marginOnlyMsTotal = 0;
for (let i = 0; i < ITERATIONS; i += 1) {
  const t0 = performance.now();
  serverAggregates.map(computeMargins);
  marginOnlyMsTotal += performance.now() - t0;
}

const rawJsonBytes = Buffer.byteLength(JSON.stringify(logs), 'utf8');
const rpcJsonBytes = Buffer.byteLength(JSON.stringify(serverAggregates), 'utf8');

console.log('=== Local 50,000-row Aggregation Benchmark ===');
console.log(`Rows seeded:                 ${ROW_COUNT.toLocaleString()}`);
console.log(`Subjects:                    ${SUBJECT_COUNT}`);
console.log(`BEFORE client JS avg (ms):   ${(clientAggMsTotal / ITERATIONS).toFixed(2)} ms (${ITERATIONS} runs)`);
console.log(`AFTER  TS margin avg (ms):   ${(marginOnlyMsTotal / ITERATIONS).toFixed(4)} ms (${ITERATIONS} runs)`);
console.log(`BEFORE raw JSON payload:     ${(rawJsonBytes / 1024 / 1024).toFixed(2)} MB (${rawJsonBytes.toLocaleString()} bytes)`);
console.log(`AFTER  RPC JSON payload:     ${rpcJsonBytes.toLocaleString()} bytes`);
console.log(`Payload reduction:           ${((1 - rpcJsonBytes / rawJsonBytes) * 100).toFixed(4)}%`);

// Optional live Supabase HTTP benchmark when credentials are provided
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const email = process.env.BENCH_USER_EMAIL;
const password = process.env.BENCH_USER_PASSWORD;

if (supabaseUrl && supabaseAnonKey && email && password) {
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(supabaseUrl, supabaseAnonKey);
  const { error: authErr } = await client.auth.signInWithPassword({ email, password });
  if (authErr) throw authErr;

  const tRaw0 = performance.now();
  const { data: rawRows, error: rawErr } = await client
    .from('attendance_logs')
    .select('id, user_id, subject_id, session_date, status, note, created_at');
  const tRawMs = performance.now() - tRaw0;
  if (rawErr) throw rawErr;

  const tRpc0 = performance.now();
  const { data: rpcRows, error: rpcErr } = await client.rpc(
    'get_subject_attendance_stats',
    { p_include_archived: false },
  );
  const tRpcMs = performance.now() - tRpc0;
  if (rpcErr) throw rpcErr;

  console.log('\n=== Live Supabase HTTP Benchmark ===');
  console.log(`BEFORE select(*) rows:       ${rawRows?.length ?? 0} rows in ${tRawMs.toFixed(1)} ms (PostgREST default cap is 1,000 rows unless paginated)`);
  console.log(`AFTER  RPC rows:             ${rpcRows?.length ?? 0} rows in ${tRpcMs.toFixed(1)} ms`);

  await client.auth.signOut();
} else {
  console.log('\n(Set SUPABASE_URL, SUPABASE_ANON_KEY, BENCH_USER_EMAIL, BENCH_USER_PASSWORD to also measure live HTTP round-trips.)');
  console.log('For Postgres EXPLAIN (ANALYZE, BUFFERS) on 50k rows, run supabase/benchmarks/benchmark_50k.sql in Supabase SQL Editor.');
}
