"use client";

import { CoinStats } from "@/lib/types";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const COLORS = [
  "#0088FE",
  "#00C49F",
  "#FFBB28",
  "#FF8042",
  "#8884D8",
  "#82CA9D",
  "#FFC658",
  "#FF7C7C",
];

interface CoinAnalysisCardProps {
  preferredCoins: CoinStats[];
  bestPerformingCoins: CoinStats[];
  worstPerformingCoins: CoinStats[];
  formatNumber: (value: string | number) => string;
}

export default function CoinAnalysisCard({
  preferredCoins,
  bestPerformingCoins,
  worstPerformingCoins,
  formatNumber,
}: CoinAnalysisCardProps) {
  const coinVolumeData = preferredCoins.slice(0, 10).map((coin) => ({
    name: coin.coin,
    volume: coin.totalVolume,
  }));

  const coinPnlData = [
    ...bestPerformingCoins.map((coin) => ({
      name: coin.coin,
      pnl: coin.totalPnl,
      type: "Best",
    })),
    ...worstPerformingCoins.map((coin) => ({
      name: coin.coin,
      pnl: coin.totalPnl,
      type: "Worst",
    })),
  ];

  return (
    <div className="space-y-6">
      {/* Coin Distribution Chart */}
      {coinVolumeData.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
            Top Coins by Trading Volume
          </h3>
          <ResponsiveContainer width="100%" height={400}>
            <PieChart>
              <Pie
                data={coinVolumeData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) =>
                  `${name} ${((percent || 0) * 100).toFixed(0)}%`
                }
                outerRadius={120}
                fill="#8884d8"
                dataKey="volume"
              >
                {coinVolumeData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={COLORS[index % COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip formatter={(value: number) => formatNumber(value)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Coin Performance Chart */}
      {coinPnlData.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
            Best & Worst Performing Coins
          </h3>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={coinPnlData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip formatter={(value: number) => formatNumber(value)} />
              <Bar dataKey="pnl" fill="#8884d8" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Coin Statistics Table */}
      {preferredCoins.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
            Detailed Coin Statistics
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Coin
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Trades
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Volume
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Total PnL
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Win Rate
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Avg PnL
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {preferredCoins.slice(0, 15).map((coin) => (
                  <tr key={coin.coin} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                      {coin.coin}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-600 dark:text-gray-400">
                      {coin.tradeCount}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-600 dark:text-gray-400">
                      {formatNumber(coin.totalVolume)}
                    </td>
                    <td
                      className={`px-4 py-3 text-sm text-right font-medium ${
                        coin.totalPnl >= 0 ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formatNumber(coin.totalPnl)}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-600 dark:text-gray-400">
                      {(coin.winRate * 100).toFixed(1)}%
                    </td>
                    <td
                      className={`px-4 py-3 text-sm text-right ${
                        coin.avgPnl >= 0 ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formatNumber(coin.avgPnl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}





