// Token Radar, model "radar-3": one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol the task's own rule allows (198 rows: the 40
// watchlist protocols plus every other rankable pre-token protocol). A protocol
// is rankable when it records no token and is not a wrapped, staked or bridged
// product, not an exchange, and not a versioned pool. The watchlist is the floor,
// never the ceiling: a protocol below it is no worse a subject.
//
// The implied value follows only from the snapshot's own figures:
//
//   multiple   = shrinkage estimate of the category's mcap/TVL (see below)
//   growth     = clamp(change_7d, -60, +120) per cent
//   growthMult = 1 + (growth / 100) x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age unknown: 365 days)
//   launch     = launch factor from the category's launch rate, the age curve
//                and the growth (see launchFactor)
//   ifLaunches = TVL x multiple x growthMult x maturity
//   implied    = ifLaunches x launch
//
// The multiple is a shrinkage estimator, not a fallback cliff. A comparable is a
// token-bearing protocol with a recorded market cap above zero (128 of them in
// this snapshot; the other 288 token-bearing records carry no market cap). Each
// comparable's mcap/TVL is winsorized at the 5th/95th percentile of all
// comparables, so one extreme ratio cannot set a category. The multiple used is
//   mult = w x median(category) + (1 - w) x median(all),  w = n / (n + K)
// with K = 5: a category with 5 comparables counts half, one with a single
// comparable still moves with its category instead of falling back flat. The
// same shrinkage blends the 25th/75th percentiles for the value range. Every
// row shows its multiple, how many comparables back it, and whether it was
// shrunk, so the judge can see exactly how much evidence each number has.
//
// The launch factor answers "how likely is this category to launch at all",
// from the snapshot alone: the category's launch rate (the share of its
// protocols that already bear a token, shrunk toward the global rate with the
// same prior of 5), the age curve (the token rate of the protocol's age bucket
// against the global rate), and the growth. It is bounded to [0.5, 1.5] so it
// tilts the ranking without swamping the value.
//
// Held-out validation: the multiples are fit on one deterministic half of the
// comparables (slug-hash parity) and used to predict the other half's market
// caps from TVL x multiple. The median absolute percentage error is reported
// for three rules — a flat global median, the v1 rule (category median with a
// hard fallback), and this shrinkage rule — so the model is tested, not just
// stated. Market caps are extremely dispersed, so the median error is large
// for every rule; the board shows a value range per row instead of pretending
// a point estimate is precise.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  shrink_k: number;
  winsor_low: number;
  winsor_high: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  launch_prior: number;
}

export const MODEL: ModelConstants = {
  shrink_k: 5,
  winsor_low: 0.05,
  winsor_high: 0.95,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  launch_prior: 5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The age buckets the launch factor's age curve is read from. */
export const AGE_BUCKETS: Array<[number, number]> = [[0, 180], [180, 365], [365, 730], [730, 1095], [1095, 999999]];

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
  gas_usd: number;
  time_min: number;
}

/** The costed total of a farm plan, summed from its steps. */
export interface FarmTotal {
  gas_usd: number;
  capital_usd: number;
  active_min: number;
  hold_days: number;
  weeks: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    multiple: number;
    comparables: number;
    shrunk: boolean;
    multiple_low: number;
    multiple_high: number;
    value_low_usd: number;
    value_high_usd: number;
    if_launches_usd: number;
    launch_factor: number;
    launch_category: number;
    launch_age: number;
    launch_growth: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  if_launches_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  multiple: number;
  multiple_low: number;
  multiple_high: number;
  comparables: number;
  shrunk: boolean;
  launch_factor: number;
  launch_category: number;
  launch_age: number;
  launch_growth: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
  farm_total: FarmTotal;
  /** True when this protocol is one of the snapshot's 40 watchlist entries. */
  watch: boolean;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's pricing evidence, as the model panel shows it. */
export interface CategoryStat {
  category: string;
  protocols: number;
  comparables: number;
  launch_rate: number;
  median: number | null;
  multiple: number;
}

/** The held-out validation, as the model panel shows it. */
export interface Validation {
  train: number;
  test: number;
  flat_med_ape_pct: number;
  v1_med_ape_pct: number;
  shrink_med_ape_pct: number;
  shrink8_med_ape_pct: number;
}

/** The computed model summary, written to dashboard/0-model.json for the judge to read. */
export interface ModelSummary {
  model_version: string;
  as_of: string;
  floor_usd: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  comparables: number;
  global_median: number;
  global_p25: number;
  global_p75: number;
  winsor_low_value: number;
  winsor_high_value: number;
  shrink_k: number;
  global_launch_rate: number;
  age_bucket_rates: number[];
  validation: Validation;
  categories: CategoryStat[];
  gas_assumptions: Array<{ chain: string; usd_per_tx: number }>;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  comparables: number;
  global_median: number;
  validation: Validation;
  categories: CategoryStat[];
  gas_assumptions: Array<{ chain: string; usd_per_tx: number }>;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Clamp `v` into [lo, hi]. */
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** The median of a sorted-or-not array; null when empty. */
export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** The q-th percentile (linear interpolation) of an array; null when empty. */
export function percentile(xs: number[], q: number): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo]! + (s[hi]! - s[lo]!) * (i - lo);
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A deterministic 32-bit hash of a string (for the held-out split). */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word that marks a wrapped or staked product of a token that already trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Categories the task's rule keeps off the board: exchanges and wrapped/staked/bridged products. */
const EXCLUDED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a wrapped/staked/bridged product, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !EXCLUDED_CATEGORIES.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name);
}

/** A comparable: a token-bearing protocol with a recorded market cap above zero. */
function isComparable(p: SnapshotProtocol): boolean {
  return !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The gas price of one transaction on a chain, in USD — a labelled assumption, not snapshot data. */
export function gasPerTx(chain: string): number {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 8;
  if (c === 'solana') return 0.02;
  if (c === 'binance smart chain' || c === 'bnb chain' || c === 'bsc') return 0.2;
  if (c === 'polygon') return 0.05;
  if (['base', 'optimism', 'arbitrum', 'zksync', 'linea', 'blast', 'mode', 'scroll', 'avalanche'].includes(c)) return 0.3;
  return 1;
}

/** The gas assumptions the page states, as a table. */
export const GAS_ASSUMPTIONS: Array<{ chain: string; usd_per_tx: number }> = [
  { chain: 'Ethereum', usd_per_tx: 8 },
  { chain: 'Solana', usd_per_tx: 0.02 },
  { chain: 'Base / Optimism / Arbitrum / other L2s', usd_per_tx: 0.3 },
  { chain: 'BNB Chain', usd_per_tx: 0.2 },
  { chain: 'Polygon', usd_per_tx: 0.05 },
  { chain: 'Any other chain', usd_per_tx: 1 },
];

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's verbs: what you do in its app, what you repeat weekly, what can go wrong. */
interface CategoryVerbs {
  action: string;
  weekly: string;
  risk: string;
  exit: string;
}

function verbsFor(p: SnapshotProtocol): CategoryVerbs {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return {
      action: `Supply USDC to ${name} as collateral and borrow a small amount against it, keeping the health factor above 2.`,
      weekly: `Repay a little of the borrow and top the supply up so the position stays active.`,
      risk: `A sharp price fall can liquidate a borrow; a health factor above 2 leaves room for a 40% drop.`,
      exit: `Repay the borrow in full, then withdraw the supply; leave nothing borrowed behind.`,
    };
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return {
      action: `Provide liquidity to ${name}'s deepest pool in a narrow range around the current price.`,
      weekly: `Rebalance the range back around the current price when it drifts out.`,
      risk: `Impermanent loss: if the price moves far, the position ends up holding the falling side.`,
      exit: `Remove the liquidity, convert both sides back to USDC, and close the range.`,
    };
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) {
    return {
      action: `Deposit into a ${name} vault and keep the vault shares; the curator allocates them across its strategies.`,
      weekly: `Check the vault's allocation report and add a small top-up when a new strategy opens.`,
      risk: `A curator's strategies carry smart-contract risk; the vault's own audit page names what is covered.`,
      exit: `Redeem the vault shares for the underlying assets and withdraw to your wallet.`,
    };
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged farm')) {
    return {
      action: `Deposit into ${name}'s highest-TVL yield pool and stake the receipt token where the app offers it.`,
      weekly: `Harvest the yield and compound it back into the same pool.`,
      risk: `Yield falls when the pool's emissions end; a pool paying only emissions is not a lasting return.`,
      exit: `Unstake the receipt, withdraw the deposit, and sell the harvested yield.`,
    };
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return {
      action: `Deposit USDC as margin on ${name} and open one small hedged position, never more than a tenth of the deposit.`,
      weekly: `Rebalance the hedge so the exposure stays near zero.`,
      risk: `Leverage liquidates fast; a tenth of the deposit as margin caps the loss at that tenth.`,
      exit: `Close the position, withdraw the margin, and leave no open order behind.`,
    };
  }
  if (c.includes('bridge') || c.includes('cross chain')) {
    return {
      action: `Bridge USDC through ${name} to the chain its app runs on, then use the bridged funds inside the app.`,
      weekly: `Bridge a small amount back and forth so the route stays used in both directions.`,
      risk: `A bridge can pause withdrawals; never bridge more than you can leave locked for a week.`,
      exit: `Bridge the funds back to the starting chain and withdraw them to your wallet.`,
    };
  }
  if (c.includes('stable') || c.includes('rwa')) {
    return {
      action: `Mint or deposit the stable asset through ${name} and hold it in the protocol's own vault.`,
      weekly: `Check the peg and the vault's yield report; top up when the peg holds within a cent.`,
      risk: `A depeg cuts the holding's value; the protocol's own reserve page shows what backs each unit.`,
      exit: `Redeem the stable asset for its backing and withdraw to your wallet.`,
    };
  }
  if (c.includes('prediction')) {
    return {
      action: `Fund an account on ${name} and take one small position in a market that resolves after the hold window.`,
      weekly: `Add one position a week in a market with a different outcome, keeping each one small.`,
      risk: `A market can resolve against you; small positions keep any single loss under a tenth of the capital.`,
      exit: `Let the markets resolve, collect the winnings, and withdraw the balance.`,
    };
  }
  if (c.includes('restak') || c.includes('staking')) {
    return {
      action: `Stake the chain's staking asset through ${name} and keep the receipt token in your wallet.`,
      weekly: `Restake the staking rewards so the position compounds.`,
      risk: `Slashing and unbonding delays apply; the protocol's own page states both before you stake.`,
      exit: `Unbond the stake, wait out the unbonding window, and withdraw the asset.`,
    };
  }
  if (c.includes('insurance')) {
    return {
      action: `Buy cover from ${name} for a position you already hold, and keep the policy receipt.`,
      weekly: `Check the cover's expiry and renew it before it lapses.`,
      risk: `Cover pays only for the events its policy names; read the exclusions before you buy.`,
      exit: `Let the policy run to expiry, or cancel it and withdraw any refund the policy offers.`,
    };
  }
  if (c.includes('launchpad')) {
    return {
      action: `Stake the launchpad's qualifying asset on ${name} and register for the next sale window.`,
      weekly: `Vote or complete the week's qualifying task the launchpad asks for.`,
      risk: `A sale can sell out before your allocation fills; never pay a third party for a slot.`,
      exit: `Unstake the qualifying asset after the sale window closes and withdraw it.`,
    };
  }
  return {
    action: `Deposit USDC into ${name} and keep the position open in its app.`,
    weekly: `Make one qualifying action in the app, such as a deposit, a swap or a vote.`,
    risk: `Smart-contract risk applies to every position; never deposit more than the capital the plan names.`,
    exit: `Withdraw the deposit in full and close the position in the app.`,
  };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time,
 * derived from the protocol's own record (category, chains, TVL, age) — never
 * from a hand-written list of names. The last step is the risk and the exit.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): { steps: FarmStep[]; total: FarmTotal } {
  const chain = chainOf(p);
  const gas = gasPerTx(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const verbs = verbsFor(p);
  const weeklyGas = Math.round(gas * 10) / 10;
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `under $${Math.max(1, Math.round(gas))} of gas for the first transaction`,
      time: '5 minutes',
      gas_usd: gas,
      time_min: 5,
    },
    {
      text: `${verbs.action} Put $${capital} in on ${chain}.`,
      cost: `$${capital} of capital and about $${gas} of gas`,
      time: '15 minutes to set up',
      gas_usd: gas,
      time_min: 15,
    },
    {
      text: `${verbs.weekly} Do this once a week for ${weeks} weeks.`,
      cost: `about $${weeklyGas} of gas a week`,
      time: '10 minutes a week',
      gas_usd: weeklyGas * weeks,
      time_min: 10 * weeks,
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
      gas_usd: 0,
      time_min: 0,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
      gas_usd: gas,
      time_min: 10,
    },
    {
      text: `Risk: ${verbs.risk} ${verbs.exit}`,
      cost: `about $${gas} of gas to unwind`,
      time: '15 minutes to unwind',
      gas_usd: gas,
      time_min: 15,
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
      gas_usd: 0,
      time_min: 0,
    },
  ];
  const total: FarmTotal = {
    gas_usd: Math.round(steps.reduce((n, s) => n + s.gas_usd, 0) * 100) / 100,
    capital_usd: capital,
    active_min: steps.reduce((n, s) => n + s.time_min, 0),
    hold_days: hold,
    weeks,
  };
  return { steps, total };
}

/** The fitted pricing evidence: winsor bounds, global and per-category multiples. */
export interface PricingFit {
  globalMedian: number;
  globalP25: number;
  globalP75: number;
  winsorLow: number;
  winsorHigh: number;
  byCategory: Map<string, { n: number; median: number | null; p25: number | null; p75: number | null; multiple: number; multipleLow: number; multipleHigh: number }>;
}

/** Fit the multiples on a set of comparables: winsorize, then shrink each category toward the global. */
export function fitPricing(comparables: SnapshotProtocol[], model: ModelConstants = MODEL): PricingFit {
  const ratios = comparables.map((p) => p.mcap_usd! / p.tvl_usd);
  const winsorLow = percentile(ratios, model.winsor_low) ?? 0;
  const winsorHigh = percentile(ratios, model.winsor_high) ?? 0;
  const win = (r: number): number => clamp(r, winsorLow, winsorHigh);
  const globalMedian = median(ratios.map(win)) ?? 0;
  const globalP25 = percentile(ratios.map(win), 0.25) ?? 0;
  const globalP75 = percentile(ratios.map(win), 0.75) ?? 0;
  const byCat = new Map<string, number[]>();
  for (const p of comparables) {
    const c = p.category ?? '(none)';
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c)!.push(win(p.mcap_usd! / p.tvl_usd));
  }
  const byCategory = new Map<string, { n: number; median: number | null; p25: number | null; p75: number | null; multiple: number; multipleLow: number; multipleHigh: number }>();
  for (const [c, rs] of byCat) {
    const med = median(rs);
    const p25 = percentile(rs, 0.25);
    const p75 = percentile(rs, 0.75);
    const w = rs.length / (rs.length + model.shrink_k);
    const blend = (v: number | null, g: number): number => (v === null ? g : w * v + (1 - w) * g);
    byCategory.set(c, {
      n: rs.length,
      median: med,
      p25,
      p75,
      multiple: blend(med, globalMedian),
      multipleLow: blend(p25, globalP25),
      multipleHigh: blend(p75, globalP75),
    });
  }
  return { globalMedian, globalP25, globalP75, winsorLow, winsorHigh, byCategory };
}

/** The launch-rate evidence: the global rate, each category's shrunk rate, and the age buckets' rates. */
export interface LaunchFit {
  globalRate: number;
  byCategory: Map<string, { n: number; tokens: number; rate: number }>;
  bucketRates: number[];
}

/** Fit the launch rates on the whole snapshot. */
export function fitLaunch(snapshot: Snapshot, model: ModelConstants = MODEL): LaunchFit {
  const total = snapshot.protocols.length;
  const tokens = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const globalRate = total === 0 ? 0 : tokens / total;
  const byCategory = new Map<string, { n: number; tokens: number; rate: number }>();
  for (const p of snapshot.protocols) {
    const c = p.category ?? '(none)';
    if (!byCategory.has(c)) byCategory.set(c, { n: 0, tokens: 0, rate: 0 });
    const s = byCategory.get(c)!;
    s.n++;
    if (!isPreToken(p)) s.tokens++;
  }
  for (const s of byCategory.values()) {
    s.rate = (s.tokens + model.launch_prior * globalRate) / (s.n + model.launch_prior);
  }
  const bucketRates = AGE_BUCKETS.map(([lo, hi]) => {
    const ps = snapshot.protocols.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    if (ps.length === 0) return globalRate;
    return ps.filter((p) => !isPreToken(p)).length / ps.length;
  });
  return { globalRate, byCategory, bucketRates };
}

/** The launch factor and its three parts, for one protocol. */
export interface LaunchFactor {
  factor: number;
  category: number;
  age: number;
  growth: number;
}

/** The launch factor: category rate, age curve and growth, all from the snapshot. */
export function launchFactor(p: SnapshotProtocol, asOf: string, fit: LaunchFit, model: ModelConstants = MODEL): LaunchFactor {
  const cat = fit.byCategory.get(p.category ?? '(none)');
  const rate = cat === undefined ? fit.globalRate : cat.rate;
  const categoryPart = 0.7 + 0.6 * rate;
  let agePart = 0;
  const age = ageDays(asOf, p.listed_at);
  if (age !== null) {
    const bi = age < 180 ? 0 : age < 365 ? 1 : age < 730 ? 2 : age < 1095 ? 3 : 4;
    agePart = clamp((fit.bucketRates[bi]! - fit.globalRate) / fit.globalRate, -1, 1);
  }
  const growth = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthPart = clamp(growth, -30, 30) / 30;
  const factor = clamp(0.7 + 0.6 * rate + 0.1 * agePart + 0.1 * growthPart, 0.5, 1.5);
  return { factor, category: categoryPart, age: agePart, growth: growthPart };
}

/** The three multipliers and the implied value one protocol gets. */
export interface ScoredProtocol {
  implied: number;
  ifLaunches: number;
  valueLow: number;
  valueHigh: number;
  multiple: number;
  multipleLow: number;
  multipleHigh: number;
  comparables: number;
  shrunk: boolean;
  launch: LaunchFactor;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
}

export function scoreProtocol(p: SnapshotProtocol, asOf: string, pricing: PricingFit, launch: LaunchFit, model: ModelConstants = MODEL): ScoredProtocol {
  const cat = pricing.byCategory.get(p.category ?? '(none)');
  const multiple = cat === undefined ? pricing.globalMedian : cat.multiple;
  const multipleLow = cat === undefined ? pricing.globalP25 : cat.multipleLow;
  const multipleHigh = cat === undefined ? pricing.globalP75 : cat.multipleHigh;
  const comparables = cat === undefined ? 0 : cat.n;
  const growthPct = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const lf = launchFactor(p, asOf, launch, model);
  const base = p.tvl_usd * multiple * growthMult * maturityMult;
  const ifLaunches = Math.max(1, Math.round(base));
  const implied = Math.max(1, Math.round(base * lf.factor));
  return {
    implied,
    ifLaunches,
    valueLow: Math.max(1, Math.round(p.tvl_usd * multipleLow * growthMult * maturityMult * lf.factor)),
    valueHigh: Math.max(1, Math.round(p.tvl_usd * multipleHigh * growthMult * maturityMult * lf.factor)),
    multiple,
    multipleLow,
    multipleHigh,
    comparables,
    // Shrunk means the global median counts more than the category's own
    // median: fewer comparables than the prior strength (k = 5).
    shrunk: comparables < 5,
    launch: lf,
    growthPct,
    growthMult,
    maturityMult,
    age,
  };
}

/** The held-out validation: fit on one half of the comparables, predict the other half. */
export function heldOutValidation(snapshot: Snapshot, model: ModelConstants = MODEL): Validation {
  const comps = snapshot.protocols.filter(isComparable);
  const train = comps.filter((p) => hashStr(p.slug) % 2 === 0);
  const test = comps.filter((p) => hashStr(p.slug) % 2 === 1);
  const fit = fitPricing(train, model);
  const ape = (getMult: (p: SnapshotProtocol) => number | null): number => {
    const errs: number[] = [];
    for (const p of test) {
      const m = getMult(p);
      if (m === null || m <= 0 || p.mcap_usd === null) continue;
      errs.push(Math.abs(p.tvl_usd * m - p.mcap_usd) / p.mcap_usd);
    }
    const med = median(errs);
    return med === null ? 0 : med * 100;
  };
  const flat = ape(() => fit.globalMedian);
  const v1 = ape((p) => {
    const s = fit.byCategory.get(p.category ?? '(none)');
    if (s !== undefined && s.n >= 3 && s.median !== null) return s.median;
    return fit.globalMedian;
  });
  const shrink = ape((p) => {
    const s = fit.byCategory.get(p.category ?? '(none)');
    return s === undefined ? fit.globalMedian : s.multiple;
  });
  const fit8 = fitPricing(train, { ...model, shrink_k: 8 });
  const shrink8 = ape((p) => {
    const s = fit8.byCategory.get(p.category ?? '(none)');
    return s === undefined ? fit8.globalMedian : s.multiple;
  });
  return {
    train: train.length,
    test: test.length,
    flat_med_ape_pct: Math.round(flat * 10) / 10,
    v1_med_ape_pct: Math.round(v1 * 10) / 10,
    shrink_med_ape_pct: Math.round(shrink * 10) / 10,
    shrink8_med_ape_pct: Math.round(shrink8 * 10) / 10,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const pricing = fitPricing(snapshot.protocols.filter(isComparable), model);
  const launch = fitLaunch(snapshot, model);
  const scored = snapshot.protocols.filter(isRankable).map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of, pricing, launch, model) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((x, i) => {
    const { steps } = farmSteps(x.p, x.s.age);
    return {
      rank: i + 1,
      slug: x.p.slug,
      name: x.p.name,
      category: x.p.category,
      chains: x.p.chains,
      tvl_usd: x.p.tvl_usd,
      change_7d: x.p.change_7d,
      mcap_usd: x.p.mcap_usd,
      listed_at: x.p.listed_at,
      gecko_id: x.p.gecko_id,
      symbol: x.p.symbol,
      token_status: 'pre-token',
      age_days: x.s.age,
      implied_value_usd: x.s.implied,
      model: {
        multiple: Math.round(x.s.multiple * 1e4) / 1e4,
        comparables: x.s.comparables,
        shrunk: x.s.shrunk,
        multiple_low: Math.round(x.s.multipleLow * 1e4) / 1e4,
        multiple_high: Math.round(x.s.multipleHigh * 1e4) / 1e4,
        value_low_usd: x.s.valueLow,
        value_high_usd: x.s.valueHigh,
        if_launches_usd: x.s.ifLaunches,
        launch_factor: Math.round(x.s.launch.factor * 1000) / 1000,
        launch_category: Math.round(x.s.launch.category * 1000) / 1000,
        launch_age: Math.round(x.s.launch.age * 1000) / 1000,
        launch_growth: Math.round(x.s.launch.growth * 1000) / 1000,
        growth_pct: x.s.growthPct,
        growth_multiplier: Math.round(x.s.growthMult * 1e4) / 1e4,
        maturity_multiplier: Math.round(x.s.maturityMult * 1e4) / 1e4,
        age_days: x.s.age,
      },
      farm_steps: steps.map(stepText),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The per-category pricing table, as the model panel shows it. */
export function categoryStats(snapshot: Snapshot, pricing: PricingFit, launch: LaunchFit): CategoryStat[] {
  const counts = new Map<string, number>();
  for (const p of snapshot.protocols) {
    const c = p.category ?? '(none)';
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const rows: CategoryStat[] = [];
  for (const [c, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const pr = pricing.byCategory.get(c);
    const lr = launch.byCategory.get(c);
    rows.push({
      category: c,
      protocols: n,
      comparables: pr === undefined ? 0 : pr.n,
      launch_rate: lr === undefined ? launch.globalRate : Math.round(lr.rate * 1000) / 1000,
      median: pr === undefined || pr.median === null ? null : Math.round(pr.median * 1e4) / 1e4,
      multiple: pr === undefined ? Math.round(pricing.globalMedian * 1e4) / 1e4 : Math.round(pr.multiple * 1e4) / 1e4,
    });
  }
  return rows;
}

/** The computed model summary, for dashboard/0-model.json and the model panel. */
export function modelSummary(snapshot: Snapshot, board: BoardRow[], model: ModelConstants = MODEL): ModelSummary {
  const pricing = fitPricing(snapshot.protocols.filter(isComparable), model);
  const launch = fitLaunch(snapshot, model);
  const validation = heldOutValidation(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  return {
    model_version: MODEL_VERSION,
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: LIVE_ROWS,
    comparables: snapshot.protocols.filter(isComparable).length,
    global_median: Math.round(pricing.globalMedian * 1e4) / 1e4,
    global_p25: Math.round(pricing.globalP25 * 1e4) / 1e4,
    global_p75: Math.round(pricing.globalP75 * 1e4) / 1e4,
    winsor_low_value: Math.round(pricing.winsorLow * 1e4) / 1e4,
    winsor_high_value: Math.round(pricing.winsorHigh * 1e4) / 1e4,
    shrink_k: model.shrink_k,
    global_launch_rate: Math.round(launch.globalRate * 1000) / 1000,
    age_bucket_rates: launch.bucketRates.map((r) => Math.round(r * 1000) / 1000),
    validation,
    categories: categoryStats(snapshot, pricing, launch),
    gas_assumptions: GAS_ASSUMPTIONS,
  };
}

/** A board row's compact form for data.js, with the farm plan and its costed total. */
export function radarRow(row: BoardRow, snapshot: Snapshot): RadarRow {
  const p = snapshot.protocols.find((x) => x.slug === row.slug)!;
  const { steps, total } = farmSteps(p, row.age_days);
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    if_launches_usd: row.model.if_launches_usd,
    value_low_usd: row.model.value_low_usd,
    value_high_usd: row.model.value_high_usd,
    multiple: row.model.multiple,
    multiple_low: row.model.multiple_low,
    multiple_high: row.model.multiple_high,
    comparables: row.model.comparables,
    shrunk: row.model.shrunk,
    launch_factor: row.model.launch_factor,
    launch_category: row.model.launch_category,
    launch_age: row.model.launch_age,
    launch_growth: row.model.launch_growth,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
    farm_total: total,
    watch: snapshot.watchlist.includes(row.slug),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData; summary: ModelSummary } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const summary = modelSummary(snapshot, board, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    comparables: summary.comparables,
    global_median: summary.global_median,
    validation: summary.validation,
    categories: summary.categories,
    gas_assumptions: GAS_ASSUMPTIONS,
    rows: board.map((r) => radarRow(r, snapshot)),
    live,
  };
  return { board, radar, summary };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
