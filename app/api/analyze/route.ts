import { NextResponse } from "next/server";
import axios from "axios";
import {
  AddressData,
  AggregateAnalysis,
  AddressAnalysis,
} from "@/lib/types";
import { analyzeAddress } from "@/lib/analyzer";

const LEADERBOARD_URL =
  "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard";
const HYPERLIQUID_API_URL = "https://api.hyperliquid.xyz/info";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit") || "20");
    const sortBy = searchParams.get("sortBy") || "month";

    // Fetch leaderboard
    const leaderboardResponse = await axios.get(LEADERBOARD_URL, {
      timeout: 10000,
    });

    const sortedRows = [...leaderboardResponse.data.leaderboardRows];

    // Sort by specified time period
    if (sortBy === "week") {
      sortedRows.sort((a, b) => {
        const aWeek = a.windowPerformances.find(
          (wp: [string, { pnl: string; roi: string; vlm: string }]) => wp[0] === "week"
        )?.[1];
        const bWeek = b.windowPerformances.find(
          (wp: [string, { pnl: string; roi: string; vlm: string }]) => wp[0] === "week"
        )?.[1];
        const aPnl = aWeek ? parseFloat(aWeek.pnl) : 0;
        const bPnl = bWeek ? parseFloat(bWeek.pnl) : 0;
        return bPnl - aPnl;
      });
    } else {
      sortedRows.sort((a, b) => {
        const aMonth = a.windowPerformances.find(
          (wp: [string, { pnl: string; roi: string; vlm: string }]) => wp[0] === "month"
        )?.[1];
        const bMonth = b.windowPerformances.find(
          (wp: [string, { pnl: string; roi: string; vlm: string }]) => wp[0] === "month"
        )?.[1];
        const aPnl = aMonth ? parseFloat(aMonth.pnl) : 0;
        const bPnl = bMonth ? parseFloat(bMonth.pnl) : 0;
        return bPnl - aPnl;
      });
    }

    const topAddresses = sortedRows.slice(0, limit);

    // Fetch and analyze each address
    const analyses: AddressAnalysis[] = [];

    for (const row of topAddresses) {
      try {
        // Fetch address data
        const fillsResponse = await axios.post(
          HYPERLIQUID_API_URL,
          {
            type: "userFills",
            user: row.ethAddress,
          },
          { timeout: 15000 }
        );

        const userStateResponse = await axios.post(
          HYPERLIQUID_API_URL,
          {
            type: "clearinghouseState",
            user: row.ethAddress,
          },
          { timeout: 15000 }
        );

        const addressData: AddressData = {
          fills: fillsResponse.data?.data || [],
          positions: userStateResponse.data?.data?.positions || [],
          user: {
            marginSummary: userStateResponse.data?.data?.marginSummary || undefined,
          },
        };

        // Analyze address
        const analysis = analyzeAddress(row.ethAddress, row, addressData);
        analyses.push(analysis);

        // Add delay to avoid rate limiting
        await new Promise((resolve) => setTimeout(resolve, 200));
      } catch (error) {
        console.error(`Error analyzing address ${row.ethAddress}:`, error);
        // Continue with next address even if one fails
      }
    }

    // Calculate aggregate statistics
    const coinMap = new Map<
      string,
      { traderCount: number; totalVolume: number }
    >();

    analyses.forEach((analysis) => {
      analysis.strategy.preferredCoins.forEach((coin) => {
        if (!coinMap.has(coin.coin)) {
          coinMap.set(coin.coin, { traderCount: 0, totalVolume: 0 });
        }
        const stats = coinMap.get(coin.coin)!;
        stats.traderCount++;
        stats.totalVolume += coin.totalVolume;
      });
    });

    const commonCoins = Array.from(coinMap.entries())
      .map(([coin, stats]) => ({ coin, ...stats }))
      .sort((a, b) => b.traderCount - a.traderCount)
      .slice(0, 20);

    // Calculate average trading style
    const styles = analyses.map((a) => a.strategy.tradingStyle);
    const avgTradingStyle = {
      style: "mixed" as const,
      avgHoldingPeriod:
        styles.reduce((sum, s) => sum + s.avgHoldingPeriod, 0) / styles.length,
      avgLeverage:
        styles.reduce((sum, s) => sum + s.avgLeverage, 0) / styles.length,
      longShortRatio:
        styles.reduce((sum, s) => sum + s.longShortRatio, 0) / styles.length,
      avgPositionSize:
        styles.reduce((sum, s) => sum + s.avgPositionSize, 0) / styles.length,
      tradeFrequency:
        styles.reduce((sum, s) => sum + s.tradeFrequency, 0) / styles.length,
    };

    // Count popular strategies
    const strategyCounts = new Map<string, number>();
    styles.forEach((s) => {
      strategyCounts.set(s.style, (strategyCounts.get(s.style) || 0) + 1);
    });

    const popularStrategies = Array.from(strategyCounts.entries())
      .map(([strategy, count]) => ({ strategy, count }))
      .sort((a, b) => b.count - a.count);

    const aggregateAnalysis: AggregateAnalysis = {
      topTraders: analyses,
      commonCoins,
      avgTradingStyle,
      popularStrategies,
    };

    return NextResponse.json(aggregateAnalysis);
  } catch (error: any) {
    console.error("Error in analyze endpoint:", error);
    return NextResponse.json(
      { error: "Failed to analyze leaderboard", details: error.message },
      { status: 500 }
    );
  }
}

