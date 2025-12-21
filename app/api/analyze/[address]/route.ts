import { NextResponse } from "next/server";
import axios from "axios";
import {
  LeaderboardRow,
  AddressData,
  EnhancedAddressAnalysis,
  Fill,
  Position,
} from "@/lib/types";
import { analyzeAddress, calculateEnhancedMetrics } from "@/lib/analyzer";
import { generateAIAnalysis } from "@/lib/ai-analyzer";
import { getCachedData, getCachedDataAnyAge, saveCachedData, mergeFills, CacheableObject } from "@/lib/data-cache";

const LEADERBOARD_URL =
  "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard";
const HYPERLIQUID_API_URL = "https://api.hyperliquid.xyz/info";

/**
 * Retry wrapper for API calls with exponential backoff
 */
async function retryApiCall<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: unknown;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      // Check if it's a retryable error
      const isRetryable = 
        (error && typeof error === "object" && "code" in error && 
         (error.code === "ECONNRESET" || error.code === "ETIMEDOUT" || error.code === "ENOTFOUND")) ||
        (error && typeof error === "object" && "response" in error &&
         error.response && typeof error.response === "object" && "status" in error.response &&
         typeof error.response.status === "number" && error.response.status >= 500);
      
      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }
      
      const delay = baseDelay * Math.pow(2, attempt - 1);
      console.log(`⚠️ API call failed (attempt ${attempt}/${maxRetries}), retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params;
    console.log("Analyzing address:", address);

    if (!address || !address.startsWith("0x")) {
      return NextResponse.json(
        { error: "Invalid address format" },
        { status: 400 }
      );
    }

    // Fetch leaderboard to find the address
    console.log("Fetching leaderboard...");
    const leaderboardResponse = await retryApiCall(() =>
      axios.get(LEADERBOARD_URL, {
        timeout: 20000, // Increased timeout
      })
    );

    let leaderboardRow = leaderboardResponse.data.leaderboardRows.find(
      (row: LeaderboardRow) =>
        row.ethAddress.toLowerCase() === address.toLowerCase()
    );

    // If not in leaderboard, create a minimal leaderboard row
    if (!leaderboardRow) {
      console.log("Address not found in leaderboard, creating minimal row");
      leaderboardRow = {
        ethAddress: address,
        accountValue: "0",
        windowPerformances: [
          ["day", { pnl: "0", roi: "0", vlm: "0" }],
          ["week", { pnl: "0", roi: "0", vlm: "0" }],
          ["month", { pnl: "0", roi: "0", vlm: "0" }],
          ["allTime", { pnl: "0", roi: "0", vlm: "0" }],
        ],
        prize: 0,
        displayName: null,
      };
    }

    console.log("Found/created leaderboard row, checking cache...");

    // Check cache first (30 minute cache duration)
    let fills: Fill[] = [];
    let clearinghouseState: CacheableObject = {};
    const existingDataAnyAge = getCachedDataAnyAge(address);
    const cacheDurationMs = 30 * 60 * 1000; // 30 minutes
    const cachedData = getCachedData(address, cacheDurationMs);
    
    if (cachedData) {
      fills = cachedData.fills || [];
      clearinghouseState = cachedData.clearinghouseState || {};
    } else {
      console.log("📡 Fetching fresh data from API (single userFills)...");
      
      try {
        // Fetch latest fills once with retry
        const fillsResponse = await retryApiCall(() =>
          axios.post(
            HYPERLIQUID_API_URL,
            {
              type: "userFills",
              user: address,
            },
            { timeout: 30000 } // Increased timeout to 30s
          )
        );
        const newFills = Array.isArray(fillsResponse.data)
          ? fillsResponse.data
          : fillsResponse.data?.data || [];
        
        // Fetch user state (positions, margin summary) with retry
        const userStateResponse = await retryApiCall(() =>
          axios.post(
            HYPERLIQUID_API_URL,
            {
              type: "clearinghouseState",
              user: address,
            },
            { timeout: 30000 } // Increased timeout to 30s
          )
        );
        
        // Extract clearinghouse state (direct object)
        const latestClearinghouseState =
          userStateResponse.data?.data || userStateResponse.data || {};
        
        // Merge new fills with any historical cached fills to keep older data
        fills = mergeFills(existingDataAnyAge?.fills || [], newFills);
        clearinghouseState =
          Object.keys(latestClearinghouseState || {}).length > 0
            ? latestClearinghouseState
            : existingDataAnyAge?.clearinghouseState || {};
        
        // Save merged data to cache (keeps historical + latest)
        saveCachedData(address, fills, clearinghouseState, leaderboardRow);
      } catch (apiError) {
        console.error("❌ Failed to fetch fresh data from API:", apiError);
        
        // Fallback to cached data (even if expired) if API fails
        if (existingDataAnyAge) {
          console.log("⚠️ Using cached data as fallback (API unavailable)");
          fills = existingDataAnyAge.fills || [];
          clearinghouseState = existingDataAnyAge.clearinghouseState || {};
        } else {
          // No cache available, throw error
          throw new Error(
            `Failed to fetch data from API and no cached data available: ${
              apiError instanceof Error ? apiError.message : "Unknown error"
            }`
          );
        }
      }
    }

    // Extract positions from clearinghouseState
    let positions: Position[] = [];
    if (clearinghouseState?.assetPositions && Array.isArray(clearinghouseState.assetPositions)) {
      positions = clearinghouseState.assetPositions
        .map((ap: { position?: Position }) => ap.position)
        .filter((p): p is Position => p != null);
    } else if (clearinghouseState?.positions && Array.isArray(clearinghouseState.positions)) {
      positions = clearinghouseState.positions as Position[];
    }
    
    console.log(`📊 Data summary: ${fills.length} fills, ${positions.length} positions`);

    // Extract marginSummary with proper type checking
    const marginSummary = clearinghouseState?.marginSummary;
    const validMarginSummary = 
      marginSummary &&
      typeof marginSummary === "object" &&
      "accountValue" in marginSummary &&
      "totalMarginUsed" in marginSummary &&
      "totalNtlPos" in marginSummary &&
      "totalRawUsd" in marginSummary &&
      typeof marginSummary.accountValue === "string" &&
      typeof marginSummary.totalMarginUsed === "string" &&
      typeof marginSummary.totalNtlPos === "string" &&
      typeof marginSummary.totalRawUsd === "string"
        ? {
            accountValue: marginSummary.accountValue,
            totalMarginUsed: marginSummary.totalMarginUsed,
            totalNtlPos: marginSummary.totalNtlPos,
            totalRawUsd: marginSummary.totalRawUsd,
          }
        : undefined;

    const addressData: AddressData = {
      fills: fills,
      positions: positions,
      user: {
        marginSummary: validMarginSummary,
      },
    };
    
    console.log("AddressData prepared:", {
      fillsCount: addressData.fills?.length || 0,
      positionsCount: addressData.positions?.length || 0,
      hasMarginSummary: !!addressData.user?.marginSummary,
    });

    // Analyze the address
    console.log("Analyzing address data...");
    const analysis = analyzeAddress(address, leaderboardRow, addressData);
    const enhancedMetrics = calculateEnhancedMetrics(fills, positions);
    
    // Generate AI analysis (optional, won't fail if unavailable)
    console.log("Generating AI analysis...");
    let aiAnalysis = null;
    try {
      aiAnalysis = await generateAIAnalysis(address, analysis, enhancedMetrics, fills);
      if (aiAnalysis) {
        console.log("AI analysis generated successfully");
      } else {
        console.log("AI analysis skipped (no API key or error)");
      }
    } catch (error) {
      console.error("AI analysis failed, continuing with statistical analysis only:", error);
    }

    const enhancedAnalysis: EnhancedAddressAnalysis = {
      ...analysis,
      enhancedMetrics,
      aiAnalysis: aiAnalysis || undefined,
    };

    console.log("Analysis complete");
    return NextResponse.json(enhancedAnalysis);
  } catch (error: unknown) {
    console.error("Error analyzing address:", error);
    const errorDetails: Record<string, unknown> = {
      message: error instanceof Error ? error.message : "Unknown error",
    };
    if (error && typeof error === "object" && "response" in error) {
      const axiosError = error as { response?: { data?: unknown; status?: number } };
      errorDetails.response = axiosError.response?.data;
      errorDetails.status = axiosError.response?.status;
    }
    console.error("Error details:", errorDetails);

    if (error && typeof error === "object" && "response" in error) {
      const axiosError = error as { response?: { status?: number } };
      if (axiosError.response?.status === 404) {
        return NextResponse.json(
          { error: "Address not found or has no trading data" },
          { status: 404 }
        );
      }
    }

    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      {
        error: "Failed to analyze address",
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}

