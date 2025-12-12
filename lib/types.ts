// Types for Hyperliquid Leaderboard and Trading Data

export interface WindowPerformance {
  pnl: string;
  roi: string;
  vlm: string; // volume
}

export interface LeaderboardRow {
  ethAddress: string;
  accountValue: string;
  windowPerformances: [
    ["day", WindowPerformance],
    ["week", WindowPerformance],
    ["month", WindowPerformance],
    ["allTime", WindowPerformance]
  ];
  prize: number;
  displayName: string | null;
}

export interface LeaderboardResponse {
  leaderboardRows: LeaderboardRow[];
}

// Trading data from Hyperliquid API
export interface Fill {
  coin: string;
  px: string;
  sz: string;
  side: "A" | "B"; // A = Ask (sell), B = Bid (buy)
  time: number;
  closedPnl?: string;
  oid: number;
  hash?: string;
  startPosition?: string;
  dir?: string;
  fee?: string;
}

export interface Position {
  coin: string;
  szi: string; // size
  entryPx: string;
  leverage: {
    value: string;
  };
  liquidationPx?: string;
  marginUsed: string;
  positionValue: string;
  returnOnEquity: string;
  unrealizedPnl: string;
}

export interface AddressData {
  fills?: Fill[];
  positions?: Position[];
  user?: {
    marginSummary?: {
      accountValue: string;
      totalMarginUsed: string;
      totalNtlPos: string;
      totalRawUsd: string;
    };
  };
}

// Analysis types
export interface CoinStats {
  coin: string;
  tradeCount: number;
  totalVolume: number;
  totalPnl: number;
  winCount: number;
  lossCount: number;
  winRate: number;
  avgPnl: number;
  maxPnl: number;
  minPnl: number;
}

export interface TradingStyle {
  style: "scalper" | "swing" | "day" | "position" | "mixed";
  avgHoldingPeriod: number; // in hours
  avgLeverage: number;
  longShortRatio: number; // long trades / short trades
  avgPositionSize: number;
  tradeFrequency: number; // trades per day
  // Enhanced metrics
  profitLossRatio?: number; // avg profit / avg loss
  avgWinHoldingPeriod?: number; // hours
  avgLossHoldingPeriod?: number; // hours
  coinConcentration?: number; // Herfindahl index
  directionalBias?: number; // overall long/short bias
  leverageEscalation?: boolean; // increasing leverage over time
}

export interface EnhancedMetrics {
  profitLossRatio: number;
  avgWinHoldingPeriod: number;
  avgLossHoldingPeriod: number;
  coinConcentration: number;
  directionalBias: number;
  leverageEscalation: boolean;
  totalProfit: number;
  totalLoss: number;
  avgProfit: number;
  avgLoss: number;
}

export interface StrategyInsights {
  preferredCoins: CoinStats[];
  bestPerformingCoins: CoinStats[];
  worstPerformingCoins: CoinStats[];
  tradingStyle: TradingStyle;
  commonPatterns: string[];
}

export interface WeaknessAnalysis {
  worstCoins: CoinStats[];
  commonLossPatterns: string[];
  avgLossSize: number;
  maxDrawdown: number;
  riskAreas: string[];
}

export interface AddressAnalysis {
  address: string;
  displayName: string | null;
  accountValue: string;
  weekPnl: string;
  monthPnl: string;
  weekRoi: string;
  monthRoi: string;
  strategy: StrategyInsights;
  weaknesses: WeaknessAnalysis;
  totalTrades: number;
  winRate: number;
}

export interface AggregateAnalysis {
  topTraders: AddressAnalysis[];
  commonCoins: { coin: string; traderCount: number; totalVolume: number }[];
  avgTradingStyle: TradingStyle;
  popularStrategies: { strategy: string; count: number }[];
}

// AI Analysis types
export interface AIAnalysis {
  profile: {
    nickname: string; // e.g., "Dead Bull", "Sniper", "Scalper"
    style: string;
    summary: string;
  };
  strengths: string[];
  weaknesses: string[];
  patterns: string[];
  assessment: string;
  lessons: string[];
}

export interface EnhancedAddressAnalysis extends AddressAnalysis {
  enhancedMetrics?: EnhancedMetrics;
  aiAnalysis?: AIAnalysis;
}

