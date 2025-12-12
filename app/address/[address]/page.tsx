"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  EnhancedAddressAnalysis,
  TradingStyle,
} from "@/lib/types";
import AIAnalysisComponent from "@/components/AIAnalysis";
import TradingMetricsCard from "@/components/TradingMetricsCard";
import CoinAnalysisCard from "@/components/CoinAnalysisCard";

export default function AddressPage() {
  const params = useParams();
  const address = params.address as string;
  const [analysis, setAnalysis] = useState<EnhancedAddressAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (address) {
      fetchAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  const fetchAnalysis = async () => {
    try {
      setLoading(true);
      setError(null);

      console.log("Fetching analysis for address:", address);
      
      // Call the dedicated analyze endpoint for this address
      const response = await fetch(`/api/analyze/${address}`);
      
      console.log("Response status:", response.status, response.statusText);
      
      if (!response.ok) {
        let errorMessage = "Failed to fetch analysis";
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.details || errorMessage;
          console.error("Error response:", errorData);
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const addressAnalysis: EnhancedAddressAnalysis = await response.json();
      console.log("Analysis received:", addressAnalysis);
      setAnalysis(addressAnalysis);
    } catch (err) {
      console.error("Error fetching analysis:", err);
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      setError(errorMessage);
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


  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading analysis...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 max-w-md">
            <p className="text-red-800 dark:text-red-200 mb-4">Error: {error}</p>
            <Link
              href="/"
              className="text-blue-600 dark:text-blue-400 hover:underline"
            >
              ← Back to Leaderboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  const coinVolumeData = analysis.strategy.preferredCoins.slice(0, 10).map(
    (coin) => ({
      name: coin.coin,
      volume: coin.totalVolume,
    })
  );

  const coinPnlData = [
    ...analysis.strategy.bestPerformingCoins.map((coin) => ({
      name: coin.coin,
      pnl: coin.totalPnl,
      type: "Best",
    })),
    ...analysis.strategy.worstPerformingCoins.map((coin) => ({
      name: coin.coin,
      pnl: coin.totalPnl,
      type: "Worst",
    })),
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <Link
          href="/"
          className="text-blue-600 dark:text-blue-400 hover:underline mb-6 inline-block"
        >
          ← Back to Leaderboard
        </Link>

        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
            {analysis.displayName || "Trader Analysis"}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 font-mono text-sm">
            {analysis.address}
          </p>
        </div>

        {/* Performance Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              Account Value
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {formatNumber(analysis.accountValue)}
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              7D PnL
            </div>
            <div
              className={`text-2xl font-bold ${
                parseFloat(analysis.weekPnl) >= 0
                  ? "text-green-600"
                  : "text-red-600"
              }`}
            >
              {formatNumber(analysis.weekPnl)}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              ROI: {formatROI(analysis.weekRoi)}
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              30D PnL
            </div>
            <div
              className={`text-2xl font-bold ${
                parseFloat(analysis.monthPnl) >= 0
                  ? "text-green-600"
                  : "text-red-600"
              }`}
            >
              {formatNumber(analysis.monthPnl)}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              ROI: {formatROI(analysis.monthRoi)}
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              Win Rate
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {(analysis.winRate * 100).toFixed(1)}%
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              {analysis.totalTrades} total trades
            </div>
          </div>
        </div>

        {/* AI Analysis */}
        {analysis.aiAnalysis ? (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
              🤖 AI-Powered Deep Analysis
            </h2>
            <AIAnalysisComponent analysis={analysis.aiAnalysis} />
          </div>
        ) : (
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-6 mb-8">
            <h2 className="text-xl font-semibold text-yellow-900 dark:text-yellow-200 mb-2">
              ⚠️ AI Analysis Unavailable
            </h2>
            <p className="text-yellow-800 dark:text-yellow-300">
              AI analysis is not available. This could be because:
            </p>
            <ul className="list-disc list-inside mt-2 text-yellow-800 dark:text-yellow-300 space-y-1">
              <li>OpenAI API key is not configured</li>
              <li>No trading data available for analysis</li>
              <li>AI service temporarily unavailable</li>
            </ul>
            <p className="text-sm text-yellow-700 dark:text-yellow-400 mt-3">
              Statistical analysis is still available below.
            </p>
          </div>
        )}

        {/* Trading Style & Metrics - Improved Layout */}
        <TradingMetricsCard
          tradingStyle={analysis.strategy.tradingStyle}
          enhancedMetrics={analysis.enhancedMetrics}
          formatNumber={formatNumber}
        />

        {/* Coin Analysis - Consolidated */}
        <CoinAnalysisCard
          preferredCoins={analysis.strategy.preferredCoins}
          bestPerformingCoins={analysis.strategy.preferredCoins
            .filter((c) => c.totalPnl > 0)
            .sort((a, b) => b.totalPnl - a.totalPnl)
            .slice(0, 5)}
          worstPerformingCoins={analysis.strategy.preferredCoins
            .filter((c) => c.totalPnl < 0)
            .sort((a, b) => a.totalPnl - b.totalPnl)
            .slice(0, 5)}
          formatNumber={formatNumber}
        />

        {/* Strategy Patterns */}
        {analysis.strategy.commonPatterns.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
              Trading Patterns
            </h2>
            <ul className="list-disc list-inside space-y-2 text-gray-700 dark:text-gray-300">
              {analysis.strategy.commonPatterns.map((pattern, index) => (
                <li key={index}>{pattern}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Weaknesses */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            Risk Areas & Weaknesses
          </h2>
          {analysis.weaknesses.worstCoins.length > 0 && (
            <div className="mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
                Worst Performing Coins:
              </h3>
              <div className="flex flex-wrap gap-2">
                {analysis.weaknesses.worstCoins.map((coin) => (
                  <span
                    key={coin.coin}
                    className="px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200 rounded-full text-sm"
                  >
                    {coin.coin}: {formatNumber(coin.totalPnl)}
                  </span>
                ))}
              </div>
            </div>
          )}
          {analysis.weaknesses.riskAreas.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
                Risk Areas:
              </h3>
              <ul className="list-disc list-inside space-y-1 text-gray-700 dark:text-gray-300">
                {analysis.weaknesses.riskAreas.map((area, index) => (
                  <li key={index}>{area}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                Avg Loss Size
              </div>
              <div className="text-lg font-semibold text-red-600">
                {formatNumber(analysis.weaknesses.avgLossSize)}
              </div>
            </div>
            <div>
              <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                Max Drawdown
              </div>
              <div className="text-lg font-semibold text-red-600">
                {formatNumber(analysis.weaknesses.maxDrawdown)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

