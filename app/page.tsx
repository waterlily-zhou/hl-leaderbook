"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LeaderboardRow } from "@/lib/types";

export default function Home() {
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"week" | "month">("month");

  useEffect(() => {
    fetchLeaderboard();
  }, [sortBy]);

  const fetchLeaderboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/leaderboard?limit=20&sortBy=${sortBy}`);
      if (!response.ok) {
        throw new Error("Failed to fetch leaderboard");
      }
      const data = await response.json();
      setLeaderboard(data.addresses);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (value: string | number) => {
    const num = typeof value === "string" ? parseFloat(value) : value;
    if (isNaN(num)) return "0";
    if (Math.abs(num) >= 1000000) {
      return `$${(num / 1000000).toFixed(2)}M`;
    }
    if (Math.abs(num) >= 1000) {
      return `$${(num / 1000).toFixed(2)}K`;
    }
    return `$${num.toFixed(2)}`;
  };

  const formatROI = (value: string) => {
    const num = parseFloat(value);
    if (isNaN(num)) return "0%";
    return `${(num * 100).toFixed(2)}%`;
  };

  const getPnlColor = (pnl: string) => {
    const num = parseFloat(pnl);
    if (num > 0) return "text-green-600";
    if (num < 0) return "text-red-600";
    return "text-gray-600";
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
            Hyperliquid Leaderboard Analysis
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Top traders by 7D and 30D PnL - Click on any address to see detailed trading analysis
          </p>
        </div>

        <div className="mb-6 flex gap-4">
          <button
            onClick={() => setSortBy("week")}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              sortBy === "week"
                ? "bg-blue-600 text-white"
                : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
            }`}
          >
            Sort by 7D PnL
          </button>
          <button
            onClick={() => setSortBy("month")}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              sortBy === "month"
                ? "bg-blue-600 text-white"
                : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
            }`}
          >
            Sort by 30D PnL
          </button>
          <Link
            href="/analysis"
            className="px-4 py-2 rounded-lg font-medium bg-purple-600 text-white hover:bg-purple-700 transition-colors"
          >
            View Aggregate Analysis
          </Link>
        </div>

        {loading && (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-4 text-gray-600 dark:text-gray-400">Loading leaderboard...</p>
          </div>
        )}

        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
            <p className="text-red-800 dark:text-red-200">Error: {error}</p>
          </div>
        )}

        {!loading && !error && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-900">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Rank
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Address / Name
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Account Value
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      7D PnL
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      7D ROI
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      30D PnL
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      30D ROI
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {leaderboard.map((row, index) => {
                    const weekPerf = row.windowPerformances.find(
                      (wp) => wp[0] === "week"
                    )?.[1];
                    const monthPerf = row.windowPerformances.find(
                      (wp) => wp[0] === "month"
                    )?.[1];

                    return (
                      <tr
                        key={row.ethAddress}
                        className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                          #{index + 1}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm">
                            {row.displayName && (
                              <div className="font-medium text-gray-900 dark:text-white">
                                {row.displayName}
                              </div>
                            )}
                            <div className="text-gray-500 dark:text-gray-400 font-mono text-xs">
                              {row.ethAddress.slice(0, 6)}...
                              {row.ethAddress.slice(-4)}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900 dark:text-white font-medium">
                          {formatNumber(row.accountValue)}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-right font-medium ${getPnlColor(
                            weekPerf?.pnl || "0"
                          )}`}
                        >
                          {formatNumber(weekPerf?.pnl || "0")}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-right ${getPnlColor(
                            weekPerf?.roi || "0"
                          )}`}
                        >
                          {formatROI(weekPerf?.roi || "0")}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-right font-medium ${getPnlColor(
                            monthPerf?.pnl || "0"
                          )}`}
                        >
                          {formatNumber(monthPerf?.pnl || "0")}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-right ${getPnlColor(
                            monthPerf?.roi || "0"
                          )}`}
                        >
                          {formatROI(monthPerf?.roi || "0")}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <Link
                            href={`/address/${row.ethAddress}`}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium"
                          >
                            Analyze →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
