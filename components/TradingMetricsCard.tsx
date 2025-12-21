"use client";

import { TradingStyle, EnhancedMetrics } from "@/lib/types";

interface TradingMetricsCardProps {
  tradingStyle: TradingStyle;
  enhancedMetrics?: EnhancedMetrics;
  formatNumber: (value: string | number) => string;
}

export default function TradingMetricsCard({
  tradingStyle,
  enhancedMetrics,
  formatNumber,
}: TradingMetricsCardProps) {
  const getStyleLabel = (style: TradingStyle["style"]) => {
    const labels: Record<TradingStyle["style"], string> = {
      scalper: "Scalper (ultra-short term)",
      day: "Day Trader",
      swing: "Swing Trader",
      position: "Position Trader",
      mixed: "Mixed Style",
    };
    return labels[style];
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
        Trading Style & Metrics
      </h3>
      
      <div className="space-y-6">
        {/* Trading Style Overview */}
        <div className="border-b border-gray-200 dark:border-gray-700 pb-4">
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">Trading Style</div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {getStyleLabel(tradingStyle.style)}
          </div>
        </div>

        {/* Core Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <MetricItem
            label="Avg Holding Period"
            value={`${tradingStyle.avgHoldingPeriod.toFixed(1)} hours`}
            subtitle={tradingStyle.avgHoldingPeriod > 0 ? formatDuration(tradingStyle.avgHoldingPeriod) : "No data"}
          />
          <MetricItem
            label="Avg Leverage"
            value={`${tradingStyle.avgLeverage.toFixed(2)}x`}
            subtitle={tradingStyle.avgLeverage > 0 ? "Current leverage" : "No positions"}
          />
          <MetricItem
            label="Trade Frequency"
            value={`${tradingStyle.tradeFrequency.toFixed(1)} trades/day`}
            subtitle="Average daily trades"
          />
          <MetricItem
            label="Long/Short Ratio"
            value={tradingStyle.longShortRatio.toFixed(2)}
            subtitle={tradingStyle.longShortRatio > 1 ? "Long bias" : tradingStyle.longShortRatio < 1 ? "Short bias" : "Neutral"}
          />
          <MetricItem
            label="Avg Position Size"
            value={formatNumber(tradingStyle.avgPositionSize)}
            subtitle="Per trade"
          />
          {enhancedMetrics && (
            <MetricItem
              label="Coin Concentration"
              value={`${(enhancedMetrics.coinConcentration * 100).toFixed(1)}%`}
              subtitle={enhancedMetrics.coinConcentration > 0.7 ? "High concentration" : "Diversified"}
            />
          )}
        </div>

        {/* Enhanced Metrics */}
        {enhancedMetrics && (
          <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
            <div className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Performance Metrics
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <MetricItem
                label="Profit/Loss Ratio"
                value={`${enhancedMetrics.profitLossRatio.toFixed(2)}:1`}
                subtitle="Avg profit vs avg loss"
                highlight={enhancedMetrics.profitLossRatio > 1}
              />
              <MetricItem
                label="Win Holding Period"
                value={`${enhancedMetrics.avgWinHoldingPeriod.toFixed(1)}h`}
                subtitle="Avg time for wins"
              />
              <MetricItem
                label="Loss Holding Period"
                value={`${enhancedMetrics.avgLossHoldingPeriod.toFixed(1)}h`}
                subtitle="Avg time for losses"
                highlight={enhancedMetrics.avgLossHoldingPeriod > enhancedMetrics.avgWinHoldingPeriod * 2}
              />
              <MetricItem
                label="Directional Bias"
                value={`${(enhancedMetrics.directionalBias * 100).toFixed(0)}% long`}
                subtitle={enhancedMetrics.directionalBias > 0.8 ? "Strong long bias" : enhancedMetrics.directionalBias < 0.2 ? "Strong short bias" : "Balanced"}
              />
            </div>
            
            {enhancedMetrics.leverageEscalation && (
              <div className="mt-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3">
                <div className="text-sm font-semibold text-yellow-800 dark:text-yellow-200">
                  ⚠️ Leverage Escalation Detected
                </div>
                <div className="text-xs text-yellow-700 dark:text-yellow-300 mt-1">
                  This trader shows increasing leverage over time, indicating potential risk escalation pattern.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MetricItem({
  label,
  value,
  subtitle,
  highlight,
}: {
  label: string;
  value: string;
  subtitle?: string;
  highlight?: boolean;
}) {
  return (
    <div>
      <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">{label}</div>
      <div className={`text-lg font-semibold ${highlight ? "text-yellow-600 dark:text-yellow-400" : "text-gray-900 dark:text-white"}`}>
        {value}
      </div>
      {subtitle && (
        <div className="text-xs text-gray-500 dark:text-gray-500 mt-1">{subtitle}</div>
      )}
    </div>
  );
}

function formatDuration(hours: number): string {
  if (hours < 1) {
    return `${Math.round(hours * 60)} minutes`;
  } else if (hours < 24) {
    return `${hours.toFixed(1)} hours`;
  } else {
    return `${(hours / 24).toFixed(1)} days`;
  }
}





