import { AddressAnalysis, AIAnalysis, EnhancedMetrics } from "./types";
import { calculateEnhancedMetrics } from "./analyzer";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

export async function generateAIAnalysis(
  address: string,
  analysis: AddressAnalysis,
  enhancedMetrics: EnhancedMetrics
): Promise<AIAnalysis | null> {
  if (!OPENAI_API_KEY) {
    console.warn("OpenAI API key not found, skipping AI analysis");
    return null;
  }

  try {
    // Prepare data summary for AI
    const dataSummary = {
      address: address.slice(0, 6) + "..." + address.slice(-4),
      displayName: analysis.displayName || "Unknown",
      accountValue: parseFloat(analysis.accountValue),
      weekPnl: parseFloat(analysis.weekPnl),
      monthPnl: parseFloat(analysis.monthPnl),
      weekRoi: parseFloat(analysis.weekRoi),
      monthRoi: parseFloat(analysis.monthRoi),
      totalTrades: analysis.totalTrades,
      winRate: (analysis.winRate * 100).toFixed(1) + "%",
      tradingStyle: analysis.strategy.tradingStyle.style,
      avgHoldingPeriod: analysis.strategy.tradingStyle.avgHoldingPeriod.toFixed(1) + " hours",
      avgLeverage: analysis.strategy.tradingStyle.avgLeverage.toFixed(2) + "x",
      longShortRatio: analysis.strategy.tradingStyle.longShortRatio.toFixed(2),
      profitLossRatio: enhancedMetrics.profitLossRatio.toFixed(2),
      avgWinHoldingPeriod: enhancedMetrics.avgWinHoldingPeriod.toFixed(1) + " hours",
      avgLossHoldingPeriod: enhancedMetrics.avgLossHoldingPeriod.toFixed(1) + " hours",
      coinConcentration: (enhancedMetrics.coinConcentration * 100).toFixed(1) + "%",
      directionalBias: (enhancedMetrics.directionalBias * 100).toFixed(1) + "% long",
      topCoins: analysis.strategy.preferredCoins.slice(0, 5).map(c => ({
        coin: c.coin,
        totalVolume: c.totalVolume,
        pnl: c.totalPnl,
        winRate: (c.winRate * 100).toFixed(1) + "%"
      })),
      bestCoins: analysis.strategy.bestPerformingCoins.map(c => ({
        coin: c.coin,
        pnl: c.totalPnl
      })),
      worstCoins: analysis.strategy.worstPerformingCoins.map(c => ({
        coin: c.coin,
        pnl: c.totalPnl
      })),
      patterns: analysis.strategy.commonPatterns,
      weaknesses: analysis.weaknesses.riskAreas,
      maxDrawdown: analysis.weaknesses.maxDrawdown,
      avgLossSize: analysis.weaknesses.avgLossSize,
    };

    const prompt = `You are a professional cryptocurrency trading analyst writing for PANews, a leading crypto media platform. Analyze the following trading data and generate a comprehensive analysis in the style of PANews articles about Hyperliquid whale traders.

Trading Data:
- Address: ${dataSummary.address}${dataSummary.displayName !== "Unknown" ? ` (${dataSummary.displayName})` : ""}
- Account Value: $${dataSummary.accountValue.toLocaleString()}
- 7D PnL: $${dataSummary.weekPnl.toLocaleString()} (ROI: ${(dataSummary.weekRoi * 100).toFixed(2)}%)
- 30D PnL: $${dataSummary.monthPnl.toLocaleString()} (ROI: ${(dataSummary.monthRoi * 100).toFixed(2)}%)
- Total Trades: ${dataSummary.totalTrades}
- Win Rate: ${dataSummary.winRate}

Trading Style:
- Style: ${dataSummary.tradingStyle}
- Average Holding Period: ${dataSummary.avgHoldingPeriod}
- Average Leverage: ${dataSummary.avgLeverage}
- Long/Short Ratio: ${dataSummary.longShortRatio}
- Profit/Loss Ratio: ${dataSummary.profitLossRatio} (average profit vs average loss)
- Win Holding Period: ${dataSummary.avgWinHoldingPeriod}
- Loss Holding Period: ${dataSummary.avgLossHoldingPeriod}
- Coin Concentration: ${dataSummary.coinConcentration}
- Directional Bias: ${dataSummary.directionalBias}

Top Coins by Volume:
${dataSummary.topCoins.map(c => `- ${c.coin}: Volume $${c.totalVolume.toLocaleString()}, PnL $${c.pnl.toLocaleString()}, Win Rate ${c.winRate}`).join("\n")}

Best Performing Coins:
${dataSummary.bestCoins.map(c => `- ${c.coin}: PnL $${c.pnl.toLocaleString()}`).join("\n")}

Worst Performing Coins:
${dataSummary.worstCoins.map(c => `- ${c.coin}: PnL $${c.pnl.toLocaleString()}`).join("\n")}

Key Patterns:
${dataSummary.patterns.map(p => `- ${p}`).join("\n")}

Risk Areas:
${dataSummary.weaknesses.map(w => `- ${w}`).join("\n")}
- Max Drawdown: $${dataSummary.maxDrawdown.toLocaleString()}
- Average Loss Size: $${Math.abs(dataSummary.avgLossSize).toLocaleString()}

Generate a comprehensive analysis in JSON format with the following structure:
{
  "profile": {
    "nickname": "A memorable nickname based on trading style (e.g., 'Dead Bull', 'Sniper', 'Scalper', 'Algorithm Trader', 'Reverse Indicator')",
    "style": "Brief style description",
    "summary": "2-3 sentence summary of the trader's overall profile and performance"
  },
  "strengths": ["Strength 1", "Strength 2", "Strength 3"],
  "weaknesses": ["Weakness 1", "Weakness 2", "Weakness 3"],
  "patterns": ["Notable pattern 1", "Notable pattern 2"],
  "assessment": "A comprehensive 3-4 paragraph assessment analyzing the trader's strategy, performance, and key characteristics. Write in the style of PANews articles - insightful, educational, and narrative.",
  "lessons": ["Lesson 1 for other traders", "Lesson 2", "Lesson 3"]
}

Focus on:
1. Identifying unique trading characteristics (e.g., "hold losers, sell winners", "dead bull", "sniper")
2. Explaining the implications of the profit/loss ratio and holding period differences
3. Highlighting risk areas and potential pitfalls
4. Providing actionable insights for other traders
5. Writing in a narrative, engaging style similar to PANews articles

Return ONLY valid JSON, no markdown formatting, no code blocks.`;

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

