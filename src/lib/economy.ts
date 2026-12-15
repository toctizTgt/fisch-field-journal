export interface MutationOutcomeInput {
  name: string;
  probability: number; // 0..1
  multiplier: number;
  priority: number; // lower number = higher priority; higher number trimmed first when sum > 1
}

export interface NormalizedMutationOutcome {
  name: string;
  effectiveProbability: number;
  multiplier: number;
  priority: number;
  trimmedAmount: number;
}

export interface OutcomeBranch {
  fishBaseValue: number;
  weightMultiplier?: number;
  sidePayout?: number; // non-multiplied bonus payouts like Souls orbs
  probability: number; // branch probability (0..1)
}

export interface OutcomeTreeInput {
  baseFishValue: number;
  baseWeightMultiplier?: number;
  mutations: MutationOutcomeInput[];
  pShiny?: number; // default 0.01
  pSparkling?: number; // default 0.01
  sidePayoutExpected?: number; // e.g. Souls orb expected C$ or duplicate bonus fish expected C$
  extraBranches?: OutcomeBranch[]; // additional bonus fish (e.g. Requies duplicate, Black Hole fish)
  baitCostPerCast?: number;
  cycleTimeSeconds: number;
}

export interface OutcomeTreeResult {
  normalizedMutations: NormalizedMutationOutcome[];
  unmutatedProbability: number;
  expectedMutationMultiplier: number;
  expectedAttributeMultiplier: number;
  expectedGrossPerCycle: number;
  expectedNetPerCycle: number;
  cyclesPerHour: number;
  netCurrencyPerHour: number;
}

/**
 * Enforces Blueprint Section 4.3 Rule 1:
 * Mutations are mutually exclusive. When sum(probabilities) > 1.0, trim excess
 * from the lowest Priority first (highest priority number), breaking ties by smaller multiplier.
 */
export function normalizeMutuallyExclusiveMutations(
  mutations: MutationOutcomeInput[]
): {
  normalized: NormalizedMutationOutcome[];
  unmutatedProbability: number;
} {
  const items = mutations.map((m, idx) => ({
    ...m,
    idx,
    prob: Math.max(0, Math.min(1, m.probability)),
    trimmed: 0,
  }));

  let total = items.reduce((acc, m) => acc + m.prob, 0);
  if (total > 1) {
    // Lowest priority first (higher priority number = lower priority), tie-break smaller multiplier
    const trimOrder = [...items].sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.multiplier - b.multiplier;
    });
    let excess = total - 1;
    for (const item of trimOrder) {
      if (excess <= 1e-12) break;
      const cut = Math.min(item.prob, excess);
      item.prob -= cut;
      item.trimmed += cut;
      excess -= cut;
    }
    total = items.reduce((acc, m) => acc + m.prob, 0);
  }

  const unmutatedProbability = Math.max(0, 1 - total);
  return {
    normalized: items.map((i) => ({
      name: i.name,
      effectiveProbability: Number(i.prob.toFixed(10)),
      multiplier: i.multiplier,
      priority: i.priority,
      trimmedAmount: Number(i.trimmed.toFixed(10)),
    })),
    unmutatedProbability: Number(unmutatedProbability.toFixed(10)),
  };
}

/**
 * Enforces Blueprint Section 4.3 Rule 2:
 * Shiny (1.85x) and Sparkling (1.85x) are independent Attributes with base p_0 = 0.01:
 *   E[Attr] = (1 + 0.85 * p_shiny) * (1 + 0.85 * p_sparkling)
 */
export function computeAttributeExpectedMultiplier(
  pShiny = 0.01,
  pSparkling = 0.01
): number {
  const clampedShiny = Math.max(0, Math.min(1, pShiny));
  const clampedSparkling = Math.max(0, Math.min(1, pSparkling));
  return (1 + 0.85 * clampedShiny) * (1 + 0.85 * clampedSparkling);
}

/**
 * Enforces Blueprint Section 4.3 Lure Speed cap at 99%:
 *   T_wait = baseWaitSeconds * (1 - min(lureSpeed, 99) / 100)
 * Values >= 99% cap out at 99% (never producing negative bite wait).
 * Negative Lure Speed (e.g., Cinder Block Rod -50%) increases wait time proportionally.
 */
export function computeEffectiveBiteWait(
  baseWaitSeconds: number,
  lureSpeed: number | "inf"
): number {
  if (lureSpeed === "inf") {
    return baseWaitSeconds * 0.01;
  }
  const capped = Math.min(lureSpeed, 99);
  return baseWaitSeconds * (1 - capped / 100);
}

/**
 * Computes non-double-counting Outcome-Tree E[Net C$/cycle] and Net C$/h.
 */
export function computeOutcomeTreeHourlyNet(
  input: OutcomeTreeInput
): OutcomeTreeResult {
  if (input.cycleTimeSeconds <= 0) {
    throw new Error("cycleTimeSeconds must be positive");
  }

  const { normalized, unmutatedProbability } =
    normalizeMutuallyExclusiveMutations(input.mutations);

  const expectedMutationMultiplier =
    unmutatedProbability * 1.0 +
    normalized.reduce(
      (acc, m) => acc + m.effectiveProbability * m.multiplier,
      0
    );

  const expectedAttributeMultiplier = computeAttributeExpectedMultiplier(
    input.pShiny ?? 0.01,
    input.pSparkling ?? 0.01
  );

  const weightMult = input.baseWeightMultiplier ?? 1.0;
  const primaryFishExpected =
    input.baseFishValue *
    weightMult *
    expectedMutationMultiplier *
    expectedAttributeMultiplier;

  const extraExpected = (input.extraBranches ?? []).reduce((acc, br) => {
    const bw = br.weightMultiplier ?? 1.0;
    const basePart =
      br.fishBaseValue * bw * expectedAttributeMultiplier +
      (br.sidePayout ?? 0);
    return acc + br.probability * basePart;
  }, 0);

  const expectedGrossPerCycle =
    primaryFishExpected + (input.sidePayoutExpected ?? 0) + extraExpected;
  const expectedNetPerCycle =
    expectedGrossPerCycle - (input.baitCostPerCast ?? 0);
  const cyclesPerHour = 3600 / input.cycleTimeSeconds;
  const netCurrencyPerHour = expectedNetPerCycle * cyclesPerHour;

  return {
    normalizedMutations: normalized,
    unmutatedProbability,
    expectedMutationMultiplier,
    expectedAttributeMultiplier,
    expectedGrossPerCycle,
    expectedNetPerCycle,
    cyclesPerHour,
    netCurrencyPerHour,
  };
}
