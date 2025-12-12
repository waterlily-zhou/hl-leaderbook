import {
  Fill,
  Position,
  AddressData,
  CoinStats,
  TradingStyle,
  WeaknessAnalysis,
  AddressAnalysis,
  LeaderboardRow,
  EnhancedMetrics,
} from "./types";

// Analyze coin preferences and performance
export function analyzeCoinPreferences(
  fills: Fill[],
  positions: Position[] = []
): CoinStats[] {
  const coinMap = new Map<string, CoinStats>();

  // Process fills
  fills.forEach((fill) => {
    const coin = fill.coin;
    if (!coinMap.has(coin)) {
      coinMap.set(coin, {
        coin,
        tradeCount: 0,
        totalVolume: 0,
        totalPnl: 0,
        winCount: 0,
        lossCount: 0,
        winRate: 0,
        avgPnl: 0,
        maxPnl: 0,
        minPnl: 0,
      });
    }

    const stats = coinMap.get(coin)!;
    stats.tradeCount++;
    const volume = parseFloat(fill.px) * parseFloat(fill.sz);
    stats.totalVolume += volume;

    if (fill.closedPnl) {
      const pnl = parseFloat(fill.closedPnl);
      stats.totalPnl += pnl;
      if (pnl > 0) {
        stats.winCount++;
      } else if (pnl < 0) {
        stats.lossCount++;
      }
      if (pnl > stats.maxPnl) stats.maxPnl = pnl;
      if (pnl < stats.minPnl) stats.minPnl = pnl;
    }
  });

  // Process positions (unrealized PnL)
  positions.forEach((pos) => {
    const coin = pos.coin;
    if (!coinMap.has(coin)) {
      coinMap.set(coin, {
        coin,
        tradeCount: 0,
        totalVolume: 0,
        totalPnl: 0,
        winCount: 0,
        lossCount: 0,
        winRate: 0,
        avgPnl: 0,
        maxPnl: 0,
        minPnl: 0,
      });
    }

    const stats = coinMap.get(coin)!;
    const unrealizedPnl = parseFloat(pos.unrealizedPnl);
    stats.totalPnl += unrealizedPnl;
    if (unrealizedPnl > 0) {
      stats.winCount++;
    } else if (unrealizedPnl < 0) {
      stats.lossCount++;
    }
  });

  // Calculate derived metrics
  const coinStats = Array.from(coinMap.values()).map((stats) => {
    const totalTrades = stats.winCount + stats.lossCount;
    stats.winRate = totalTrades > 0 ? stats.winCount / totalTrades : 0;
    stats.avgPnl = stats.tradeCount > 0 ? stats.totalPnl / stats.tradeCount : 0;
    return stats;
  });

  return coinStats.sort((a, b) => b.totalVolume - a.totalVolume);
}

// Calculate enhanced metrics
export function calculateEnhancedMetrics(
  fills: Fill[],
  positions: Position[] = []
): EnhancedMetrics {
  const winningTrades = fills.filter(
    (f) => f.closedPnl && parseFloat(f.closedPnl) > 0
  );
  const losingTrades = fills.filter(
    (f) => f.closedPnl && parseFloat(f.closedPnl) < 0
  );

  const totalProfit =
    winningTrades.reduce(
      (sum, f) => sum + (f.closedPnl ? parseFloat(f.closedPnl) : 0),
      0
    ) || 0;
  const totalLoss =
    Math.abs(
      losingTrades.reduce(
        (sum, f) => sum + (f.closedPnl ? parseFloat(f.closedPnl) : 0),
        0
      )
    ) || 0;

  const avgProfit = winningTrades.length > 0 ? totalProfit / winningTrades.length : 0;
  const avgLoss = losingTrades.length > 0 ? totalLoss / losingTrades.length : 0;
  const profitLossRatio = avgLoss > 0 ? avgProfit / avgLoss : avgProfit > 0 ? 999 : 0;

  // Calculate holding periods for wins vs losses
  const winHoldingPeriods: number[] = [];
  const lossHoldingPeriods: number[] = [];
  const fillsByCoin = new Map<string, Fill[]>();

  fills.forEach((fill) => {
    if (!fillsByCoin.has(fill.coin)) {
      fillsByCoin.set(fill.coin, []);
    }
    fillsByCoin.get(fill.coin)!.push(fill);
  });

  fillsByCoin.forEach((coinFills) => {
    const sortedFills = coinFills.sort((a, b) => a.time - b.time);
    for (let i = 0; i < sortedFills.length - 1; i++) {
      const period = (sortedFills[i + 1].time - sortedFills[i].time) / (1000 * 60 * 60);
      if (period > 0 && period < 720) {
        const pnl = sortedFills[i].closedPnl ? parseFloat(sortedFills[i].closedPnl || "0") : 0;
        if (pnl > 0) {
          winHoldingPeriods.push(period);
        } else if (pnl < 0) {
          lossHoldingPeriods.push(period);
        }
      }
    }
  });

  const avgWinHoldingPeriod =
    winHoldingPeriods.length > 0
      ? winHoldingPeriods.reduce((a, b) => a + b, 0) / winHoldingPeriods.length
      : 0;
  const avgLossHoldingPeriod =
    lossHoldingPeriods.length > 0
      ? lossHoldingPeriods.reduce((a, b) => a + b, 0) / lossHoldingPeriods.length
      : 0;

  // Calculate coin concentration (Herfindahl index)
  const coinVolumes = new Map<string, number>();
  fills.forEach((fill) => {
    const volume = parseFloat(fill.px) * parseFloat(fill.sz);
    coinVolumes.set(fill.coin, (coinVolumes.get(fill.coin) || 0) + volume);
  });

  const totalVolume = Array.from(coinVolumes.values()).reduce((a, b) => a + b, 0);
  let coinConcentration = 0;
  if (totalVolume > 0) {
    coinConcentration = Array.from(coinVolumes.values()).reduce(
      (sum, vol) => sum + Math.pow(vol / totalVolume, 2),
      0
    );
  }

  // Calculate directional bias
  let longVolume = 0;
  let shortVolume = 0;
  fills.forEach((fill) => {
    const volume = parseFloat(fill.px) * parseFloat(fill.sz);
    if (fill.dir === "Open Long" || fill.side === "B") {
      longVolume += volume;
    } else if (fill.dir === "Open Short" || fill.side === "A") {
      shortVolume += volume;
    }
  });
  const directionalBias =
    shortVolume > 0 ? longVolume / (longVolume + shortVolume) : longVolume > 0 ? 1 : 0.5;

  // Check for leverage escalation
  const leverages = positions
    .map((p) => parseFloat(p.leverage.value))
    .filter((l) => l > 0)
    .sort((a, b) => a - b);
  
  let leverageEscalation = false;
  if (leverages.length > 10) {
    const firstHalf = leverages.slice(0, Math.floor(leverages.length / 2));
    const secondHalf = leverages.slice(Math.floor(leverages.length / 2));
    const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    leverageEscalation = secondAvg > firstAvg * 1.2; // 20% increase
  }

  return {
    profitLossRatio,
    avgWinHoldingPeriod,
    avgLossHoldingPeriod,
    coinConcentration,
    directionalBias,
    leverageEscalation,
    totalProfit,
    totalLoss,
    avgProfit,
    avgLoss,
  };
}

// Analyze trading style
export function analyzeTradingStyle(
  fills: Fill[],
  positions: Position[] = []
): TradingStyle {
  if (fills.length === 0) {
    return {
      style: "mixed",
      avgHoldingPeriod: 0,
      avgLeverage: 0,
      longShortRatio: 0,
      avgPositionSize: 0,
      tradeFrequency: 0,
    };
  }

  // Calculate average holding period
  // Improved method: track open/close pairs by order ID or hash
  const holdingPeriods: number[] = [];
  const openPositions = new Map<number | string, { time: number; coin: string }>();
  
  // Sort fills by time
  const sortedFills = [...fills].sort((a, b) => a.time - b.time);
  
  sortedFills.forEach((fill) => {
    const oid = fill.oid;
    const dir = fill.dir || "";
    
    // Check if this is an open or close
    if (dir.includes("Open") || (!dir && fill.side === "B")) {
      // Opening a position
      openPositions.set(oid, { time: fill.time, coin: fill.coin });
    } else if (dir.includes("Close") || fill.closedPnl) {
      // Closing a position - find matching open
      const openPos = openPositions.get(oid);
      if (openPos && openPos.coin === fill.coin) {
        const period = (fill.time - openPos.time) / (1000 * 60 * 60); // hours
        if (period > 0 && period < 720) { // filter outliers (>30 days)
          holdingPeriods.push(period);
        }
        openPositions.delete(oid);
      }
    }
  });
  
  // Fallback: if no open/close pairs found, use time between consecutive fills of same coin
  if (holdingPeriods.length === 0) {
    const fillsByCoin = new Map<string, Fill[]>();
    fills.forEach((fill) => {
      if (!fillsByCoin.has(fill.coin)) {
        fillsByCoin.set(fill.coin, []);
      }
      fillsByCoin.get(fill.coin)!.push(fill);
    });

    fillsByCoin.forEach((coinFills) => {
      const sorted = coinFills.sort((a, b) => a.time - b.time);
      for (let i = 0; i < sorted.length - 1; i++) {
        const period = (sorted[i + 1].time - sorted[i].time) / (1000 * 60 * 60);
        if (period > 0 && period < 720) {
          holdingPeriods.push(period);
        }
      }
    });
  }

  const avgHoldingPeriod =
    holdingPeriods.length > 0
      ? holdingPeriods.reduce((a, b) => a + b, 0) / holdingPeriods.length
      : 0;

  // Calculate average leverage
  // Handle both string and number leverage values
  const leverages = positions
    .map((p) => {
      const levValue = typeof p.leverage.value === 'string' 
        ? parseFloat(p.leverage.value) 
        : p.leverage.value;
      return levValue;
    })
    .filter((l) => l > 0);
  const avgLeverage =
    leverages.length > 0
      ? leverages.reduce((a, b) => a + b, 0) / leverages.length
      : 0;

  // Calculate long/short ratio
  let longTrades = 0;
  let shortTrades = 0;
  fills.forEach((fill) => {
    if (fill.dir === "Open Long" || fill.side === "B") {
      longTrades++;
    } else if (fill.dir === "Open Short" || fill.side === "A") {
      shortTrades++;
    }
  });
  const longShortRatio =
    shortTrades > 0 ? longTrades / shortTrades : longTrades > 0 ? 999 : 0;

  // Calculate average position size
  const positionSizes = fills.map((f) => parseFloat(f.sz) * parseFloat(f.px));
  const avgPositionSize =
    positionSizes.length > 0
      ? positionSizes.reduce((a, b) => a + b, 0) / positionSizes.length
      : 0;

  // Calculate trade frequency (trades per day)
  if (fills.length === 0) {
    return {
      style: "mixed",
      avgHoldingPeriod: 0,
      avgLeverage: 0,
      longShortRatio: 0,
      avgPositionSize: 0,
      tradeFrequency: 0,
    };
  }

  const timeSpan =
    (Math.max(...fills.map((f) => f.time)) -
      Math.min(...fills.map((f) => f.time))) /
    (1000 * 60 * 60 * 24); // days
  const tradeFrequency = timeSpan > 0 ? fills.length / timeSpan : fills.length;

  // Determine trading style
  let style: TradingStyle["style"] = "mixed";
  if (avgHoldingPeriod < 1) {
    style = "scalper";
  } else if (avgHoldingPeriod < 24) {
    style = "day";
  } else if (avgHoldingPeriod < 168) {
    style = "swing";
  } else {
    style = "position";
  }

  // Calculate enhanced metrics
  const enhancedMetrics = calculateEnhancedMetrics(fills, positions);

  return {
    style,
    avgHoldingPeriod,
    avgLeverage,
    longShortRatio,
    avgPositionSize,
    tradeFrequency,
    profitLossRatio: enhancedMetrics.profitLossRatio,
    avgWinHoldingPeriod: enhancedMetrics.avgWinHoldingPeriod,
    avgLossHoldingPeriod: enhancedMetrics.avgLossHoldingPeriod,
    coinConcentration: enhancedMetrics.coinConcentration,
    directionalBias: enhancedMetrics.directionalBias,
    leverageEscalation: enhancedMetrics.leverageEscalation,
  };
}

// Analyze strategies and patterns
export function analyzeStrategies(
  fills: Fill[],
  coinStats: CoinStats[]
): string[] {
  const patterns: string[] = [];

  // Check for coin concentration
  const topCoinVolume = coinStats[0]?.totalVolume || 0;
  const totalVolume = coinStats.reduce((sum, c) => sum + c.totalVolume, 0);
  if (topCoinVolume / totalVolume > 0.5) {
    patterns.push("High concentration on single coin");
  }

  // Check for high frequency trading
  if (fills.length > 100) {
    patterns.push("High frequency trader");
  }

  // Check for leverage usage
  // Note: This would need position data to be accurate
  // const highLeverageTrades = fills.filter((f) => {
  //   return false;
  // });

  // Check for consistent winners
  const highWinRateCoins = coinStats.filter((c) => c.winRate > 0.7);
  if (highWinRateCoins.length > 0) {
    patterns.push(`Strong performance on ${highWinRateCoins.length} coins`);
  }

  return patterns;
}

// Identify weaknesses
export function identifyWeaknesses(
  fills: Fill[],
  coinStats: CoinStats[]
): WeaknessAnalysis {
  // Find worst performing coins
  const worstCoins = [...coinStats]
    .filter((c) => c.totalPnl < 0)
    .sort((a, b) => a.totalPnl - b.totalPnl)
    .slice(0, 5);

  // Analyze loss patterns
  const lossPatterns: string[] = [];
  const losingTrades = fills.filter((f) => f.closedPnl && parseFloat(f.closedPnl) < 0);
  
  if (losingTrades.length > fills.length * 0.6) {
    lossPatterns.push("High loss rate (>60%)");
  }

  const avgLossSize =
    losingTrades.length > 0
      ? losingTrades.reduce(
          (sum, f) => sum + (f.closedPnl ? parseFloat(f.closedPnl) : 0),
          0
        ) / losingTrades.length
      : 0;

  // Calculate max drawdown (simplified)
  let maxDrawdown = 0;
  let peak = 0;
  let runningPnl = 0;

  const sortedFills = [...fills]
    .filter((f) => f.closedPnl)
    .sort((a, b) => a.time - b.time);

  sortedFills.forEach((fill) => {
    if (fill.closedPnl) {
      runningPnl += parseFloat(fill.closedPnl);
      if (runningPnl > peak) {
        peak = runningPnl;
      }
      const drawdown = peak - runningPnl;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
      }
    }
  });

  // Identify risk areas
  const riskAreas: string[] = [];
  if (worstCoins.length > 0) {
    riskAreas.push(`Struggles with: ${worstCoins.map((c) => c.coin).join(", ")}`);
  }
  if (avgLossSize < -1000) {
    riskAreas.push("Large average loss size");
  }
  if (maxDrawdown > 10000) {
    riskAreas.push("Significant drawdowns");
  }

  return {
    worstCoins,
    commonLossPatterns: lossPatterns,
    avgLossSize,
    maxDrawdown,
    riskAreas,
  };
}

// Main analysis function
export function analyzeAddress(
  address: string,
  leaderboardRow: LeaderboardRow,
  addressData: AddressData
): AddressAnalysis {
  const fills = addressData.fills || [];
  const positions = addressData.positions || [];

  const coinStats = analyzeCoinPreferences(fills, positions);
  const tradingStyle = analyzeTradingStyle(fills, positions);
  const strategies = analyzeStrategies(fills, coinStats);
  const weaknesses = identifyWeaknesses(fills, coinStats);
  const enhancedMetrics = calculateEnhancedMetrics(fills, positions);

  // Get performance metrics
  const weekPerf = leaderboardRow.windowPerformances.find(
    (wp) => wp[0] === "week"
  )?.[1];
  const monthPerf = leaderboardRow.windowPerformances.find(
    (wp) => wp[0] === "month"
  )?.[1];

  // Calculate overall win rate
  const totalWins = coinStats.reduce((sum, c) => sum + c.winCount, 0);
  const totalLosses = coinStats.reduce((sum, c) => sum + c.lossCount, 0);
  const totalTrades = totalWins + totalLosses;
  const winRate = totalTrades > 0 ? totalWins / totalTrades : 0;

  // Sort coins by performance
  const preferredCoins = [...coinStats]
    .sort((a, b) => b.totalVolume - a.totalVolume)
    .slice(0, 10);
  const bestPerformingCoins = [...coinStats]
    .sort((a, b) => b.totalPnl - a.totalPnl)
    .slice(0, 5);
  const worstPerformingCoins = [...coinStats]
    .sort((a, b) => a.totalPnl - b.totalPnl)
    .slice(0, 5);

  // Enhanced pattern detection
  const enhancedPatterns = [...strategies];
  
  // Check for "hold losers, sell winners" pattern
  if (enhancedMetrics.avgLossHoldingPeriod > enhancedMetrics.avgWinHoldingPeriod * 2) {
    enhancedPatterns.push("Tends to hold losing positions longer than winning ones");
  }

  // Check for dead bull/bear pattern
  if (tradingStyle.directionalBias && tradingStyle.directionalBias > 0.8) {
    enhancedPatterns.push("Strong long bias (potential 'dead bull')");
  } else if (tradingStyle.directionalBias && tradingStyle.directionalBias < 0.2) {
    enhancedPatterns.push("Strong short bias (potential 'dead bear')");
  }

  // Check for coin obsession
  if (enhancedMetrics.coinConcentration > 0.7) {
    enhancedPatterns.push("High coin concentration - potential single coin obsession");
  }

  // Check for leverage escalation
  if (enhancedMetrics.leverageEscalation) {
    enhancedPatterns.push("Increasing leverage over time - risk escalation pattern");
  }

  return {
    address,
    displayName: leaderboardRow.displayName,
    accountValue: leaderboardRow.accountValue,
    weekPnl: weekPerf?.pnl || "0",
    monthPnl: monthPerf?.pnl || "0",
    weekRoi: weekPerf?.roi || "0",
    monthRoi: monthPerf?.roi || "0",
    strategy: {
      preferredCoins,
      bestPerformingCoins,
      worstPerformingCoins,
      tradingStyle,
      commonPatterns: enhancedPatterns,
    },
    weaknesses,
    totalTrades,
    winRate,
  };
}

