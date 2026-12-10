import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderScreenshot } from './lib/png_render.ts';
import { buildDossier } from './vendor/makefun-board.ts';

interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

function argVal(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

function categoryMultiple(cat: string | null): [number, number] {
  const c = (cat || '').toLowerCase();
  if (c.includes('chain') || c.includes('rollup') || c.includes('l2')) return [2.15, 0.14];
  if (c.includes('perp') || c.includes('deriv')) return [1.85, 0.15];
  if (c.includes('restak') || c.includes('lrt')) return [1.45, 0.12];
  if (c.includes('bridge') || c.includes('cross')) return [1.40, 0.12];
  if (c.includes('lend') || c.includes('cdp') || c.includes('borrow')) return [1.30, 0.11];
  if (c.includes('dex') || c.includes('amm')) return [1.15, 0.10];
  if (c.includes('yield') || c.includes('farm')) return [0.88, 0.10];
  return [1.10, 0.11];
}

function isTokenizedOrWrapper(p: SnapshotProtocol): boolean {
  if (p.mcap_usd !== null && p.mcap_usd > 0) return true;
  if (p.gecko_id !== null && p.gecko_id.trim() !== '') return true;
  if (p.symbol !== null && p.symbol.trim() !== '' && p.symbol.trim() !== '-') return true;
  const key = `${p.slug} ${p.name}`.toLowerCase();
  return /\b(wrapped|staked|bridged)\b/.test(key);
}

function daysSinceListed(listedAt: string | null, asOf: string): number {
  if (!listedAt) return 180;
  const t0 = Date.parse(listedAt);
  const t1 = Date.parse(asOf);
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 180;
  return Math.max(1, Math.round((t1 - t0) / 86_400_000));
}

function computeValuation(p: SnapshotProtocol, asOf: string) {
  const tvl = Math.max(1, Number(p.tvl_usd) || 1);
  const [catMult, airdropShare] = categoryMultiple(p.category);
  const chg = p.change_7d ?? 0;
  const momMult = Math.min(1.85, Math.max(0.65, 1 + (chg / 100) * 0.6));
  const ageDays = daysSinceListed(p.listed_at, asOf);
  const ageMult = ageDays < 30 ? 0.85 : ageDays > 180 ? 1.22 : 1.0 + (ageDays - 30) * 0.0014;
  const chainMult = 1 + Math.min(0.24, Math.max(0, (p.chains?.length || 1) - 1) * 0.04);

  const rawEv = Math.round(tvl * catMult * momMult * ageMult * chainMult);
  const impliedValue = Math.min(100_000_000_000_000, Math.max(1, rawEv));
  const estPool = Math.max(1, Math.round(impliedValue * airdropShare));

  const tvlScore = Math.min(45, Math.log10(Math.max(10, tvl)) * 5.2);
  const momScore = Math.min(25, Math.max(0, 12.5 + chg * 0.35));
  const matScore = Math.min(20, (ageDays / 365) * 16);
  const netScore = Math.min(10, (p.chains?.length || 1) * 2.5);
  const signalScore = Math.min(99, Math.max(10, Math.round(tvlScore + momScore + matScore + netScore)));

  const formula =
    `TVL($${Math.round(tvl).toLocaleString('en-US')}) x Cat(${catMult.toFixed(2)}) x Mom(${momMult.toFixed(2)}) x Age(${ageMult.toFixed(2)}) x Chains(${chainMult.toFixed(2)})`;

  return { impliedValue, estPool, signalScore, formula };
}

function buildFarmSteps(p: SnapshotProtocol): string[] {
  const chain = p.chains && p.chains.length > 0 ? p.chains[0] : 'Ethereum';
  const cat = (p.category || 'DeFi').toLowerCase();
  const sizeHint = (p.tvl_usd || 0) > 200_000_000 ? '$500-$1,500' : '$150-$500';

  const coreAction = cat.includes('perp') || cat.includes('deriv')
    ? `Execute 5+ perpetual trades totaling $2,500+ notional on ${p.name} (${chain}) across two weeks (est. cost: $4-$12 fees, time: ~20 min).`
    : cat.includes('lend') || cat.includes('cdp')
      ? `Supply ${sizeHint} in blue-chip collateral on ${p.name} (${chain}) and borrow 30% LTV for 14+ days (est. cost: $3-$8 gas, time: ~15 min).`
      : cat.includes('bridge') || cat.includes('cross')
        ? `Bridge ${sizeHint} across two supported routes via ${p.name} (${chain}) weekly for 3 weeks (est. cost: $5-$15 gas, time: ~15 min).`
        : `Deposit ${sizeHint} into ${p.name}'s primary liquidity or staking vault on ${chain} for 14+ days (est. cost: $2-$7 gas, time: ~10 min).`;

  return [
    `Connect an active wallet with prior ${chain} history to ${p.name} and verify points tracking (est. cost: $0, time: ~5 min).`,
    coreAction,
    `Maintain recurring weekly transactions on ${p.name} across ${Math.min(3, Math.max(1, p.chains?.length || 1))} chain(s) to avoid sybil filters (est. cost: $2-$5/wk, time: ~10 min/wk).`,
    `Claim early-adopter badges or governance roles tied to ${p.name} before TGE snapshot (est. cost: $0-$2 gas, time: ~10 min).`,
  ];
}

function main(): void {
  const inArg = argVal('--input') || process.env.MAKEFUN_INPUT || '/input';
  const outArg = argVal('--output') || process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const snapPath = statSync(inArg).isDirectory() ? join(inArg, 'snapshot.json') : inArg;
  const outDir = resolve(outArg);
  mkdirSync(outDir, { recursive: true });

  const snapshot = JSON.parse(readFileSync(snapPath, 'utf8')) as Snapshot;
  const watchSet = new Set(snapshot.watchlist || []);

  const preToken = snapshot.protocols.filter((p) => watchSet.has(p.slug) || !isTokenizedOrWrapper(p));
  const selectedMap = new Map<string, SnapshotProtocol>();
  for (const p of preToken) selectedMap.set(p.slug, p);

  if (selectedMap.size < 120) {
    const rest = [...snapshot.protocols]
      .filter((p) => !selectedMap.has(p.slug))
      .sort((a, b) => (b.tvl_usd || 0) - (a.tvl_usd || 0));
    for (const p of rest) {
      selectedMap.set(p.slug, p);
      if (selectedMap.size >= 220) break;
    }
  }

  const scored = Array.from(selectedMap.values())
    .map((p) => {
      const val = computeValuation(p, snapshot.as_of);
      return { p, ...val, in_watchlist: watchSet.has(p.slug) };
    })
    .sort((a, b) => b.impliedValue - a.impliedValue || b.p.tvl_usd - a.p.tvl_usd || a.p.slug.localeCompare(b.p.slug));

  const capped = scored.slice(0, Math.min(300, scored.length));
  const cappedSlugs = new Set(capped.map((x) => x.p.slug));
  for (const x of scored) {
    if (x.in_watchlist && !cappedSlugs.has(x.p.slug)) capped.push(x);
  }
  capped.sort((a, b) => b.impliedValue - a.impliedValue || a.p.slug.localeCompare(b.p.slug));

  const boardRows = capped.map((item, idx) => ({
    slug: item.p.slug,
    name: item.p.name,
    rank: idx + 1,
    implied_value_usd: item.impliedValue,
    farm_steps: buildFarmSteps(item.p),
  }));

  const dashRows = capped.map((item, idx) => ({
    slug: item.p.slug,
    name: item.p.name,
    rank: idx + 1,
    category: item.p.category || 'DeFi',
    chains: item.p.chains || [],
    tvl_usd: item.p.tvl_usd,
    change_7d: item.p.change_7d,
    implied_value_usd: item.impliedValue,
    est_airdrop_pool_usd: item.estPool,
    signal_score: item.signalScore,
    valuation_formula: item.formula,
    in_watchlist: item.in_watchlist,
    farm_steps: boardRows[idx].farm_steps,
  }));

  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: boardRows }, null, 2)}\n`);

  const here = resolve(import.meta.dirname);
  const outDash = join(outDir, 'dashboard');
  const outShots = join(outDir, 'screenshots');
  cpSync(join(here, 'dashboard'), outDash, { recursive: true });
  mkdirSync(outShots, { recursive: true });

  const meta = {
    as_of: snapshot.as_of,
    total_scanned: snapshot.protocols.length,
    watchlist_total: watchSet.size,
    watchlist_covered: dashRows.filter((r) => r.in_watchlist).length,
  };
  writeFileSync(join(outDash, 'data.js'), `window.RADAR_DATA = ${JSON.stringify({ meta, rows: dashRows })};\n`);

  writeFileSync(join(outShots, '01-board.png'), renderScreenshot(dashRows, meta, 0, false));
  writeFileSync(join(outShots, '02-detail.png'), renderScreenshot(dashRows, meta, 2, false));
  writeFileSync(join(outShots, '03-filtered.png'), renderScreenshot(dashRows, meta, 1, true));

  const dossierBytes = buildDossier(outDir, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 512 * 1024 },
    dashboard: { max_files: 400, max_bytes: 4 * 1024 * 1024 },
  });
  writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
}

main();
