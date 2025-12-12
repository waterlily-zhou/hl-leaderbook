import { NextResponse } from "next/server";
import axios from "axios";
import { LeaderboardResponse } from "@/lib/types";

const LEADERBOARD_URL =
  "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit") || "20");
    const sortBy = searchParams.get("sortBy") || "month"; // "week" or "month"

    const response = await axios.get<LeaderboardResponse>(LEADERBOARD_URL, {
      timeout: 10000,
    });

    const sortedRows = [...response.data.leaderboardRows];

    // Sort by specified time period
    if (sortBy === "week") {
      sortedRows.sort((a, b) => {
        const aWeek = a.windowPerformances.find(
          (wp) => wp[0] === "week"
        )?.[1];
        const bWeek = b.windowPerformances.find(
          (wp) => wp[0] === "week"
        )?.[1];
        const aPnl = aWeek ? parseFloat(aWeek.pnl) : 0;
        const bPnl = bWeek ? parseFloat(bWeek.pnl) : 0;
        return bPnl - aPnl;
      });
    } else {
      // Sort by month PnL (default)
      sortedRows.sort((a, b) => {
        const aMonth = a.windowPerformances.find(
          (wp) => wp[0] === "month"
        )?.[1];
        const bMonth = b.windowPerformances.find(
          (wp) => wp[0] === "month"
        )?.[1];
        const aPnl = aMonth ? parseFloat(aMonth.pnl) : 0;
        const bPnl = bMonth ? parseFloat(bMonth.pnl) : 0;
        return bPnl - aPnl;
      });
    }

    // Return top N addresses
    const topAddresses = sortedRows.slice(0, limit);

    return NextResponse.json({
      addresses: topAddresses,
      total: response.data.leaderboardRows.length,
    });
  } catch (error) {
    console.error("Error fetching leaderboard:", error);
    return NextResponse.json(
      { error: "Failed to fetch leaderboard data" },
      { status: 500 }
    );
  }
}

