import { AddressAnalysis, AIAnalysis, EnhancedMetrics, Fill } from "./types";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

type HourBucket = { hour: number; count: number };

type Episode = {
  coin: string;
  direction: "long" | "short";
  openTime: number;
  closeTime: number;
  holdingHours: number;
  fillsCount: number;
  grossNotional: number;
  fees: number;
  realizedPnl: number;
};

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[idx];
}

function getBuilderFee(fill: Fill): number {
  const raw = (fill as unknown as Record<string, unknown>).builderFee;
  if (typeof raw === "string" || typeof raw === "number") {
    const v = parseFloat(String(raw));
    return Number.isFinite(v) ? v : 0;
  }
  return 0;
}

/**
 * Build trade episodes (open -> close/flip) per coin.
 * Uses side to adjust signed size; assumes Buy=+size, Sell=-size.
 * Uses closedPnl as signed if provided.
 */
function buildEpisodes(fills: Fill[]): Episode[] {
  const byCoin = new Map<string, Fill[]>();
  fills.forEach((f) => {
    if (!byCoin.has(f.coin)) byCoin.set(f.coin, []);
    byCoin.get(f.coin)!.push(f);
  });

  const episodes: Episode[] = [];

  byCoin.forEach((coinFills, coin) => {
    const sorted = [...coinFills].sort((a, b) => a.time - b.time);
    let pos = 0; // signed size; >0 long, <0 short
    let episode: Omit<Episode, "holdingHours"> | null = null;

    const closeEpisode = (ep: Omit<Episode, "holdingHours">, closeTime: number) => {
      const holdingHours = Math.max((closeTime - ep.openTime) / (1000 * 60 * 60), 0);
      episodes.push({ ...ep, holdingHours });
    };

    sorted.forEach((f) => {
      const size = parseFloat(f.sz);
      const notional = parseFloat(f.px) * size;
      const fee = (parseFloat(f.fee || "0") || 0) + getBuilderFee(f);
      const pnl = f.closedPnl ? parseFloat(f.closedPnl) : 0;
      const delta = f.side === "B" ? size : -size;

      // Opening a new episode if no position
      if (pos === 0) {
        pos = delta;
        episode = {
          coin,
          direction: delta >= 0 ? "long" : "short",
          openTime: f.time,
          closeTime: f.time,
          fillsCount: 1,
          grossNotional: notional,
          fees: fee,
          realizedPnl: pnl,
        };
      } else {
        // Continue existing episode
        pos += delta;
        if (episode) {
          episode.closeTime = f.time;
          episode.fillsCount += 1;
          episode.grossNotional += Math.abs(notional);
          episode.fees += fee;
          episode.realizedPnl += pnl;
        }

        // Position closed or flipped
        if (pos === 0) {
          if (episode) {
            closeEpisode(episode, f.time);
            episode = null;
          }
        } else if ((episode?.direction === "long" && pos < 0) || (episode?.direction === "short" && pos > 0)) {
          // crossed through zero -> close previous episode at this fill, start new one
          if (episode) closeEpisode(episode, f.time);
          pos = delta;
          episode = {
            coin,
            direction: delta >= 0 ? "long" : "short",
            openTime: f.time,
            closeTime: f.time,
            fillsCount: 1,
            grossNotional: Math.abs(notional),
            fees: fee,
            realizedPnl: pnl,
          };
        }
      }
    });

    // If leftover position, close at last seen time
    const ep = episode as Omit<Episode, "holdingHours"> | null;
    if (ep) {
      closeEpisode(ep, ep.closeTime);
    }
  });

  return episodes;
}

function buildAiInput(
  address: string,
  analysis: AddressAnalysis,
  enhancedMetrics: EnhancedMetrics,
  fills: Fill[]
) {
  const closedTrades = fills.filter((f) => f.closedPnl !== undefined && f.closedPnl !== null);
  const pnlValues = closedTrades.map((f) => parseFloat(f.closedPnl || "0")).filter((v) => !Number.isNaN(v));
  const winning = pnlValues.filter((v) => v > 0);
  const losing = pnlValues.filter((v) => v < 0);

  const totalProfit = winning.reduce((a, b) => a + b, 0);
  const totalLossAbs = Math.abs(losing.reduce((a, b) => a + b, 0));
  const totalPnl = totalProfit - totalLossAbs;
  const avgWin = winning.length ? totalProfit / winning.length : 0;
  const avgLoss = losing.length ? totalLossAbs / losing.length : 0;
  const maxWin = winning.length ? Math.max(...winning) : 0;
  const maxLoss = losing.length ? Math.min(...losing) : 0; // negative number
  const maxWinPct = totalPnl !== 0 ? maxWin / Math.abs(totalPnl) : 0;
  const maxLossPct = totalPnl !== 0 ? Math.abs(maxLoss) / Math.abs(totalPnl) : 0;
  const winRate = pnlValues.length ? winning.length / pnlValues.length : 0;

  // Skew tag: quick heuristic based on tails
  let pnlSkew = "balanced";
  if (maxWin > Math.abs(maxLoss) * 1.5) pnlSkew = "positive-tail";
  else if (Math.abs(maxLoss) > maxWin * 1.5) pnlSkew = "negative-tail";

  // Time span & frequency
  const times = fills.map((f) => f.time).filter((t) => typeof t === "number");
  const oldest = times.length ? Math.min(...times) : Date.now();
  const newest = times.length ? Math.max(...times) : Date.now();
  const daysSpan = Math.max((newest - oldest) / (1000 * 60 * 60 * 24), 0.01);
  const fillsPerDay = fills.length / daysSpan;

  // Active hours (UTC)
  const hourBuckets: HourBucket[] = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
  fills.forEach((f) => {
    if (typeof f.time === "number") {
      const h = new Date(f.time).getUTCHours();
      hourBuckets[h].count += 1;
    }
  });
  const topHours = [...hourBuckets]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .filter((h) => h.count > 0);

  // Holding and overnight (approx via consecutive trades same coin)
  let overnightCount = 0;
  let holdingSamples = 0;
  const fillsByCoin = new Map<string, Fill[]>();
  fills.forEach((f) => {
    if (!fillsByCoin.has(f.coin)) fillsByCoin.set(f.coin, []);
    fillsByCoin.get(f.coin)!.push(f);
  });
  fillsByCoin.forEach((arr) => {
    const sorted = [...arr].sort((a, b) => a.time - b.time);
    for (let i = 0; i < sorted.length - 1; i++) {
      const start = sorted[i];
      const end = sorted[i + 1];
      if (typeof start.time === "number" && typeof end.time === "number") {
        holdingSamples++;
        const startDate = new Date(start.time);
        const endDate = new Date(end.time);
        if (startDate.getUTCDate() !== endDate.getUTCDate()) {
          overnightCount++;
        }
      }
    }
  });
  const overnightRatio = holdingSamples ? overnightCount / holdingSamples : 0;

  // Add-on behavior after win/loss (size escalation)
  let addAfterWin = 0,
    addAfterLoss = 0,
    cntAfterWin = 0,
    cntAfterLoss = 0;
  const lastByCoin: Record<
    string,
    {
      pnl: number;
      notional: number;
    }
  > = {};
  closedTrades
    .slice()
    .sort((a, b) => a.time - b.time)
    .forEach((f) => {
      const coin = f.coin;
      const pnl = parseFloat(f.closedPnl || "0");
      const notional = parseFloat(f.px) * parseFloat(f.sz);
      const prev = lastByCoin[coin];
      if (prev) {
        if (prev.pnl > 0) {
          cntAfterWin++;
          if (notional >= prev.notional * 1.2) addAfterWin++;
        } else if (prev.pnl < 0) {
          cntAfterLoss++;
          if (notional >= prev.notional * 1.2) addAfterLoss++;
        }
      }
      lastByCoin[coin] = { pnl, notional };
    });

  // Flip frequency (direction changes)
  const sortedFills = [...fills].sort((a, b) => a.time - b.time);
  let flips = 0;
  let transitions = 0;
  for (let i = 1; i < sortedFills.length; i++) {
    const prev = sortedFills[i - 1];
    const curr = sortedFills[i];
    if (!prev.side || !curr.side) continue;
    transitions++;
    if (prev.side !== curr.side) flips++;
  }
  const flipRate = transitions ? flips / transitions : 0;

  // Loss discipline: proportion of losses not exceeding 1.5x avgLoss
  const disciplinedLosses =
    losing.length && avgLoss > 0
      ? losing.filter((v) => Math.abs(v) <= avgLoss * 1.5).length / losing.length
      : 0;

  // Top coins already in analysis
  const topCoins = analysis.strategy.preferredCoins.slice(0, 5).map((c) => ({
    coin: c.coin,
    trades: c.tradeCount,
    volume: c.totalVolume,
    pnl: c.totalPnl,
    winRate: c.winRate,
  }));

  // Episodes for strategy-level stats
  const episodes = buildEpisodes(fills);
  const epPnls = episodes.map((e) => e.realizedPnl);
  const epWins = epPnls.filter((p) => p > 0);
  const epLosses = epPnls.filter((p) => p < 0);
  const epWinRate = epPnls.length ? epWins.length / epPnls.length : 0;
  const epAvgWin = epWins.length ? sum(epWins) / epWins.length : 0;
  const epAvgLoss = epLosses.length ? Math.abs(sum(epLosses)) / epLosses.length : 0;
  const epHoldHours = episodes.map((e) => e.holdingHours);

  return {
    address: address.slice(0, 6) + "..." + address.slice(-4),
    meta: {
      fills: fills.length,
      days: daysSpan,
      timeRange: {
        oldest,
        newest,
      },
    },
    pnl: {
      total: totalPnl,
      totalProfit,
      totalLoss: totalLossAbs,
      winRate,
      avgWin,
      avgLoss,
      maxWin,
      maxLoss,
      maxWinPct,
      maxLossPct,
      pnlSkew,
      profitLossRatio: enhancedMetrics.profitLossRatio,
      episode: {
        winRate: epWinRate,
        avgWin: epAvgWin,
        avgLoss: epAvgLoss,
        median: median(epPnls),
        p90: percentile(epPnls, 90),
        p10: percentile(epPnls, 10),
      },
    },
    frequency: {
      fillsPerDay,
      activeHoursTop3: topHours,
    },
    holding: {
      avgHours: analysis.strategy.tradingStyle.avgHoldingPeriod,
      winAvgHours: enhancedMetrics.avgWinHoldingPeriod,
      lossAvgHours: enhancedMetrics.avgLossHoldingPeriod,
      episodeMedianHours: median(epHoldHours),
      episodeP90Hours: percentile(epHoldHours, 90),
      overnightRatio,
    },
    coins: {
      top: topCoins,
      concentrationHHI: enhancedMetrics.coinConcentration,
    },
    risk: {
      addOnWinRate: cntAfterWin ? addAfterWin / cntAfterWin : 0,
      addOnLossRate: cntAfterLoss ? addAfterLoss / cntAfterLoss : 0,
      flipRate,
      lossDiscipline: disciplinedLosses,
      directionalBias: enhancedMetrics.directionalBias,
      leverageEscalation: enhancedMetrics.leverageEscalation,
    },
  };
}

export async function generateAIAnalysis(
  address: string,
  analysis: AddressAnalysis,
  enhancedMetrics: EnhancedMetrics,
  fills: Fill[]
): Promise<AIAnalysis | null> {
  if (!OPENAI_API_KEY) {
    console.warn("OpenAI API key not found, skipping AI analysis");
    return null;
  }

  try {
    const aiInput = buildAiInput(address, analysis, enhancedMetrics, fills);

    const prompt = `You are a professional cryptocurrency trading analyst writing for PANews. Use the structured trading summary below to produce an analysis.

Structured Summary (JSON):
${JSON.stringify(aiInput)}

Guidance (focus your reasoning on):
- PnL quality: win/loss balance, max win/loss share, episode PnL distribution (median/P10/P90), profit-loss ratio, tail bias.
- Pace & timing: fills/day, active hours, holding time (overall and per episode), overnight behavior.
- Positioning & concentration: top coins, concentration HHI, direction bias, leverage escalation.
- Risk habits: add-on after wins/losses, flip rate, loss discipline, fees impact.

Style & output:
- Be concise, specific, avoid generic tips.
- Write in web3 data analysis tone: narrative + insight.
- Return JSON only (no markdown) with schema:
{
  "profile": { "nickname": "...", "style": "...", "summary": "..." },
  "strengths": [...],
  "weaknesses": [...],
  "patterns": [...],
  "assessment": "3-4 paragraphs, narrative, PANews / data analysis tone",
  "lessons": [...]
}`;

    const response = await fetch(OPENAI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are a professional cryptocurrency trading analyst. Always respond with valid JSON only, no markdown formatting.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error("OpenAI API error:", error);
      return null;
    }

    const data = await response.json();
    const content = data.choices[0]?.message?.content;

    if (!content) {
      console.error("No content in OpenAI response");
      return null;
    }

    // Parse JSON response (handle potential markdown code blocks)
    let jsonContent = content.trim();
    
    // Remove markdown code blocks
    if (jsonContent.includes("```json")) {
      const jsonMatch = jsonContent.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        jsonContent = jsonMatch[1].trim();
      } else {
        jsonContent = jsonContent.replace(/```json\n?/g, "").replace(/```\n?/g, "");
      }
    } else if (jsonContent.includes("```")) {
      const codeMatch = jsonContent.match(/```\s*([\s\S]*?)\s*```/);
      if (codeMatch) {
        jsonContent = codeMatch[1].trim();
      } else {
        jsonContent = jsonContent.replace(/```\n?/g, "");
      }
    }
    
    // Try to extract JSON object if there's extra text
    const jsonMatch = jsonContent.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonContent = jsonMatch[0];
    }

    // Try to fix common JSON issues
    // Remove trailing commas before closing braces/brackets
    jsonContent = jsonContent.replace(/,(\s*[}\]])/g, "$1");
    
    // Fix unescaped newlines in strings (replace with \n)
    jsonContent = jsonContent.replace(/: "([^"]*)\n([^"]*)"/g, ': "$1\\n$2"');
    
    // Try to fix unescaped quotes in strings (this is tricky, but we'll try)
    // First, let's try to find and fix obvious issues
    
    console.log("Parsing JSON content (first 500 chars):", jsonContent.substring(0, 500));
    console.log("JSON content length:", jsonContent.length);
    
    // Try parsing with error handling
    try {
      const aiAnalysis: AIAnalysis = JSON.parse(jsonContent);
      return aiAnalysis;
    } catch (parseError) {
      console.error("JSON parse error at position:", parseError instanceof SyntaxError ? parseError.message : "Unknown");
      
      // Try to find the problematic area
      if (parseError instanceof SyntaxError && parseError.message.includes("position")) {
        const positionMatch = parseError.message.match(/position (\d+)/);
        if (positionMatch) {
          const position = parseInt(positionMatch[1]);
          const start = Math.max(0, position - 100);
          const end = Math.min(jsonContent.length, position + 100);
          console.error("Problematic area:", jsonContent.substring(start, end));
          console.error("Character at position:", jsonContent[position]);
        }
      }
      
      // Try a more lenient approach - extract just the JSON structure we need
      try {
        // Try to extract each field separately
        const profileMatch = jsonContent.match(/"profile"\s*:\s*\{[^}]*"nickname"\s*:\s*"([^"]+)",\s*"style"\s*:\s*"([^"]+)",\s*"summary"\s*:\s*"([^"]+)"/);
        const strengthsMatch = jsonContent.match(/"strengths"\s*:\s*\[([^\]]+)\]/);
        const weaknessesMatch = jsonContent.match(/"weaknesses"\s*:\s*\[([^\]]+)\]/);
        const patternsMatch = jsonContent.match(/"patterns"\s*:\s*\[([^\]]+)\]/);
        const assessmentMatch = jsonContent.match(/"assessment"\s*:\s*"([^"]+)"/);
        const lessonsMatch = jsonContent.match(/"lessons"\s*:\s*\[([^\]]+)\]/);
        
        if (profileMatch) {
          const aiAnalysis: AIAnalysis = {
            profile: {
              nickname: profileMatch[1] || "Unknown",
              style: profileMatch[2] || "Unknown",
              summary: profileMatch[3] || "No summary available",
            },
            strengths: strengthsMatch ? strengthsMatch[1].split(",").map((s: string) => s.trim().replace(/^"|"$/g, "")) : [],
            weaknesses: weaknessesMatch ? weaknessesMatch[1].split(",").map((s: string) => s.trim().replace(/^"|"$/g, "")) : [],
            patterns: patternsMatch ? patternsMatch[1].split(",").map((s: string) => s.trim().replace(/^"|"$/g, "")) : [],
            assessment: assessmentMatch ? assessmentMatch[1] : "Assessment not available",
            lessons: lessonsMatch ? lessonsMatch[1].split(",").map((s: string) => s.trim().replace(/^"|"$/g, "")) : [],
          };
          console.log("Successfully extracted AI analysis using fallback method");
          return aiAnalysis;
        }
      } catch (fallbackError) {
        console.error("Fallback extraction also failed:", fallbackError);
      }
      
      throw parseError;
    }
  } catch (error) {
    console.error("Error generating AI analysis:", error);
    return null;
  }
}

