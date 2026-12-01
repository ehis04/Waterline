export interface SyntheticConstituent {
  constituentIsin: string;
  name: string;
  weight: number;
  sector: string;
  country: string;
}

export interface SyntheticFund {
  isin: string;
  name: string;
  shortName: string;
  category: string;
  currency: string;
  terBps: number;
  constituents: SyntheticConstituent[];
}

export interface SharedHolding {
  constituentIsin: string;
  name: string;
  sector: string;
  country: string;
  weightA: number;
  weightB: number;
  overlapWeight: number;
}

export interface PairwiseOverlap {
  fundA: string;
  fundB: string;
  weightOverlap: number;
  bounds: [number, number];
  jaccardOverlap: number;
  commonEntitiesCount: number;
  sharedHoldings: SharedHolding[];
}

export interface OverlapResult {
  isins: string[];
  pairwise: PairwiseOverlap[];
  source: "api" | "offline-demo";
}

export const SYNTHETIC_FUNDS: SyntheticFund[] = [
  {
    isin: "ZZET00000017",
    name: "Plumbline Global Developed Core UCITS ETF (Acc)",
    shortName: "Global Core",
    category: "Global Equity",
    currency: "USD",
    terBps: 12,
    constituents: [
      { constituentIsin: "ZZEQ01010018", name: "Aether Technologies", weight: 0.15, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01020017", name: "Boreas Systems", weight: 0.14, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01030016", name: "Cipher Cloud Dynamics", weight: 0.12, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01040015", name: "Delta Semiconductor", weight: 0.10, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01050014", name: "Epsilon Software AG", weight: 0.09, sector: "Technology", country: "DE" },
      { constituentIsin: "ZZEQ01060013", name: "Fuji Robotics KK", weight: 0.08, sector: "Technology", country: "JP" },
      { constituentIsin: "ZZEQ01070012", name: "Galileo AI Labs", weight: 0.08, sector: "Technology", country: "UK" },
      { constituentIsin: "ZZEQ01080011", name: "Helios Microdevices", weight: 0.08, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01090010", name: "Imperial Midland Bank", weight: 0.08, sector: "Financials", country: "UK" },
      { constituentIsin: "ZZEQ01100017", name: "Nordic Rhine Capital", weight: 0.08, sector: "Financials", country: "DE" },
    ],
  },
  {
    isin: "ZZET00000025",
    name: "Plumbline Global Developed Income UCITS ETF (Dist)",
    shortName: "Global Income",
    category: "Global Equity",
    currency: "USD",
    terBps: 12,
    constituents: [
      { constituentIsin: "ZZEQ01010018", name: "Aether Technologies", weight: 0.15, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01020017", name: "Boreas Systems", weight: 0.14, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01030016", name: "Cipher Cloud Dynamics", weight: 0.12, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01040015", name: "Delta Semiconductor", weight: 0.10, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01050014", name: "Epsilon Software AG", weight: 0.09, sector: "Technology", country: "DE" },
      { constituentIsin: "ZZEQ01060013", name: "Fuji Robotics KK", weight: 0.08, sector: "Technology", country: "JP" },
      { constituentIsin: "ZZEQ01070012", name: "Galileo AI Labs", weight: 0.08, sector: "Technology", country: "UK" },
      { constituentIsin: "ZZEQ01080011", name: "Helios Microdevices", weight: 0.08, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01090010", name: "Imperial Midland Bank", weight: 0.08, sector: "Financials", country: "UK" },
      { constituentIsin: "ZZEQ01100017", name: "Nordic Rhine Capital", weight: 0.08, sector: "Financials", country: "DE" },
    ],
  },
  {
    isin: "ZZET00000033",
    name: "Plumbline US Large Cap 100 EUR-Hedged UCITS ETF (Acc)",
    shortName: "US Large Cap",
    category: "US Equity",
    currency: "EUR",
    terBps: 15,
    constituents: [
      { constituentIsin: "ZZEQ01010018", name: "Aether Technologies", weight: 0.22, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01020017", name: "Boreas Systems", weight: 0.20, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01030016", name: "Cipher Cloud Dynamics", weight: 0.16, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01040015", name: "Delta Semiconductor", weight: 0.14, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01080011", name: "Helios Microdevices", weight: 0.11, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01140013", name: "Apex Global Bancorp", weight: 0.09, sector: "Financials", country: "US" },
      { constituentIsin: "ZZEQ01150012", name: "Vanguard BioTherapeutics", weight: 0.08, sector: "Healthcare", country: "US" },
    ],
  },
  {
    isin: "ZZET00000041",
    name: "Plumbline Global Technology Titans UCITS ETF (Acc)",
    shortName: "Tech Titans",
    category: "Sector Technology",
    currency: "USD",
    terBps: 30,
    constituents: [
      { constituentIsin: "ZZEQ01010018", name: "Aether Technologies", weight: 0.18, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01020017", name: "Boreas Systems", weight: 0.16, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01030016", name: "Cipher Cloud Dynamics", weight: 0.15, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01040015", name: "Delta Semiconductor", weight: 0.14, sector: "Technology", country: "US" },
      { constituentIsin: "ZZEQ01050014", name: "Epsilon Software AG", weight: 0.11, sector: "Technology", country: "DE" },
      { constituentIsin: "ZZEQ01060013", name: "Fuji Robotics KK", weight: 0.10, sector: "Technology", country: "JP" },
      { constituentIsin: "ZZEQ01070012", name: "Galileo AI Labs", weight: 0.08, sector: "Technology", country: "UK" },
      { constituentIsin: "ZZEQ01080011", name: "Helios Microdevices", weight: 0.08, sector: "Technology", country: "US" },
    ],
  },
  {
    isin: "ZZET00000058",
    name: "Plumbline Europe Stoxx Select UCITS ETF (Dist)",
    shortName: "Europe Select",
    category: "European Equity",
    currency: "EUR",
    terBps: 18,
    constituents: [
      { constituentIsin: "ZZEQ01050014", name: "Epsilon Software AG", weight: 0.16, sector: "Technology", country: "DE" },
      { constituentIsin: "ZZEQ01100017", name: "Nordic Rhine Capital", weight: 0.15, sector: "Financials", country: "DE" },
      { constituentIsin: "ZZEQ01130014", name: "Atlantic Trust Ireland", weight: 0.14, sector: "Financials", country: "IE" },
      { constituentIsin: "ZZEQ01170010", name: "Rhone Pasteur Laboratories", weight: 0.13, sector: "Healthcare", country: "FR" },
      { constituentIsin: "ZZEQ01190018", name: "Eire Genomics", weight: 0.12, sector: "Healthcare", country: "IE" },
      { constituentIsin: "ZZEQ01210014", name: "Krona Motors Europa", weight: 0.11, sector: "Consumer Discretionary", country: "DE" },
      { constituentIsin: "ZZEQ01220013", name: "Lumiere Fashion Brands", weight: 0.10, sector: "Consumer Discretionary", country: "FR" },
      { constituentIsin: "ZZEQ01250010", name: "Atlas Heavy Logistics", weight: 0.09, sector: "Industrials", country: "DE" },
    ],
  },
  {
    isin: "ZZET00000066",
    name: "Plumbline UK Core Equity UCITS ETF (Dist)",
    shortName: "UK Core",
    category: "UK Equity",
    currency: "GBP",
    terBps: 14,
    constituents: [
      { constituentIsin: "ZZEQ01070012", name: "Galileo AI Labs", weight: 0.24, sector: "Technology", country: "UK" },
      { constituentIsin: "ZZEQ01090010", name: "Imperial Midland Bank", weight: 0.20, sector: "Financials", country: "UK" },
      { constituentIsin: "ZZEQ01120015", name: "Caledonia Mutual Corp", weight: 0.18, sector: "Financials", country: "UK" },
      { constituentIsin: "ZZEQ01160011", name: "Zenith Pharmaceuticals", weight: 0.15, sector: "Healthcare", country: "UK" },
      { constituentIsin: "ZZEQ01270018", name: "Meridian Freight Marine", weight: 0.12, sector: "Industrials", country: "UK" },
      { constituentIsin: "ZZEQ01300013", name: "North Sea Wind & Energy", weight: 0.11, sector: "Energy", country: "UK" },
    ],
  },
  {
    isin: "ZZET00000074",
    name: "Plumbline Emerging Market Stars UCITS ETF (Acc)",
    shortName: "EM Stars",
    category: "Emerging Markets",
    currency: "USD",
    terBps: 28,
    constituents: [
      { constituentIsin: "ZZEQ01060013", name: "Fuji Robotics KK", weight: 0.22, sector: "Technology", country: "JP" },
      { constituentIsin: "ZZEQ01110016", name: "Pacific Sovereign Assurance", weight: 0.20, sector: "Financials", country: "JP" },
      { constituentIsin: "ZZEQ01180019", name: "Nippon Care Diagnostics", weight: 0.18, sector: "Healthcare", country: "JP" },
      { constituentIsin: "ZZEQ01230012", name: "Sakura Leisure Holdings", weight: 0.16, sector: "Consumer Discretionary", country: "JP" },
      { constituentIsin: "ZZEQ01290016", name: "Shinkansen Heavy Tech", weight: 0.14, sector: "Industrials", country: "JP" },
      { constituentIsin: "ZZEQ01330010", name: "Kyoto Green Generation", weight: 0.10, sector: "Energy", country: "JP" },
    ],
  },
  {
    isin: "ZZET00000082",
    name: "Plumbline Global Aggregate Bond EUR-Hedged UCITS ETF (Dist)",
    shortName: "Global Bond",
    category: "Fixed Income",
    currency: "EUR",
    terBps: 16,
    constituents: [
      { constituentIsin: "ZZBD00000018", name: "Govt Bond 1-3Y", weight: 0.35, sector: "Government", country: "DE" },
      { constituentIsin: "ZZBD00000026", name: "Govt Bond 5-10Y", weight: 0.40, sector: "Government", country: "FR" },
      { constituentIsin: "ZZBD00000034", name: "Corporate Bond A-AAA", weight: 0.25, sector: "Corporate", country: "US" },
    ],
  },
];

const FUND_MAP = new Map(SYNTHETIC_FUNDS.map((f) => [f.isin, f]));

export function getFundByIsin(isin: string): SyntheticFund | undefined {
  return FUND_MAP.get(isin);
}

export function computePairwiseOverlap(isinA: string, isinB: string): PairwiseOverlap {
  const fundA = FUND_MAP.get(isinA);
  const fundB = FUND_MAP.get(isinB);

  if (!fundA || !fundB) {
    return {
      fundA: isinA,
      fundB: isinB,
      weightOverlap: 0,
      bounds: [0, 0],
      jaccardOverlap: 0,
      commonEntitiesCount: 0,
      sharedHoldings: [],
    };
  }

  const mapA = new Map(fundA.constituents.map((c) => [c.constituentIsin, c]));
  const mapB = new Map(fundB.constituents.map((c) => [c.constituentIsin, c]));

  const allKeys = new Set([...mapA.keys(), ...mapB.keys()]);
  const sharedHoldings: SharedHolding[] = [];
  let knownOverlap = 0;

  for (const [id, rowA] of mapA.entries()) {
    const rowB = mapB.get(id);
    if (rowB) {
      const overlapWeight = Math.min(rowA.weight, rowB.weight);
      knownOverlap += overlapWeight;
      sharedHoldings.push({
        constituentIsin: id,
        name: rowA.name,
        sector: rowA.sector,
        country: rowA.country,
        weightA: rowA.weight,
        weightB: rowB.weight,
        overlapWeight,
      });
    }
  }

  sharedHoldings.sort((a, b) => b.overlapWeight - a.overlapWeight);

  const totalA = fundA.constituents.reduce((s, c) => s + c.weight, 0);
  const totalB = fundB.constituents.reduce((s, c) => s + c.weight, 0);
  const unknownA = Math.max(0, 1 - totalA);
  const unknownB = Math.max(0, 1 - totalB);
  const maxBound = Math.min(1, knownOverlap + Math.min(unknownA, unknownB));

  const jaccard = allKeys.size > 0 ? sharedHoldings.length / allKeys.size : 0;

  return {
    fundA: isinA,
    fundB: isinB,
    weightOverlap: Number(knownOverlap.toFixed(4)),
    bounds: [Number(knownOverlap.toFixed(4)), Number(maxBound.toFixed(4))],
    jaccardOverlap: Number(jaccard.toFixed(4)),
    commonEntitiesCount: sharedHoldings.length,
    sharedHoldings,
  };
}

export function computeLocalOverlap(isins: string[]): OverlapResult {
  const pairwise: PairwiseOverlap[] = [];
  for (let i = 0; i < isins.length; i++) {
    for (let j = i + 1; j < isins.length; j++) {
      pairwise.push(computePairwiseOverlap(isins[i], isins[j]));
    }
  }
  return {
    isins,
    pairwise,
    source: "offline-demo",
  };
}

interface ApiPairwiseItem {
  fund_a: string;
  fund_b: string;
  weight_overlap: number;
  bounds: [number, number];
  common_entities_count: number;
}

interface ApiOverlapResponse {
  isins: string[];
  pairwise: ApiPairwiseItem[];
}

export async function fetchOverlapWithFallback(
  isins: string[],
  apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
): Promise<OverlapResult> {
  if (isins.length < 2) {
    return { isins, pairwise: [], source: "offline-demo" };
  }

  try {
    const query = encodeURIComponent(isins.join(","));
    const res = await fetch(`${apiBaseUrl}/v1/public/overlap?isins=${query}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      return computeLocalOverlap(isins);
    }

    const data = (await res.json()) as ApiOverlapResponse;
    const pairwise: PairwiseOverlap[] = data.pairwise.map((item) => {
      const local = computePairwiseOverlap(item.fund_a, item.fund_b);
      return {
        fundA: item.fund_a,
        fundB: item.fund_b,
        weightOverlap: item.weight_overlap,
        bounds: item.bounds,
        jaccardOverlap: local.jaccardOverlap,
        commonEntitiesCount: item.common_entities_count,
        sharedHoldings: local.sharedHoldings,
      };
    });

    return {
      isins: data.isins,
      pairwise,
      source: "api",
    };
  } catch {
    return computeLocalOverlap(isins);
  }
}
