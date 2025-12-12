import { NextResponse } from "next/server";
import axios from "axios";
import {
  LeaderboardRow,
  AddressData,
  EnhancedAddressAnalysis,
} from "@/lib/types";
import { analyzeAddress, calculateEnhancedMetrics } from "@/lib/analyzer";
import { generateAIAnalysis } from "@/lib/ai-analyzer";
import { getCachedData, saveCachedData, CachedAddressData } from "@/lib/data-cache";

const LEADERBOARD_URL =
  "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard";
const HYPERLIQUID_API_URL = "https://api.hyperliquid.xyz/info";

/**
 * Fetch historical fills using userFillsByTime endpoint
 * API supports up to 10000 most recent fills, 2000 per request
 * We split into 5 requests to get all available data
 */
async function fetchHistoricalFills(
  address: string,
  days: number = 30
): Promise<any[]> {
  const allFills: any[] = [];
  const endTime = Date.now();
  const targetStartTime = endTime - days * 24 * 60 * 60 * 1000; // days ago in ms
  
  // API supports up to 10000 fills, 2000 per request
  // Strategy: Use userFillsByTime with time windows
  // Since the API returns the most recent 2000 fills in the time range,
  // we need to use overlapping time windows and work backwards
  const maxFills = 10000;
  const fillsPerRequest = 2000;
  const numRequests = Math.ceil(maxFills / fillsPerRequest); // 5 requests

  console.log(`📥 Fetching fills using userFillsByTime (target: ${days} days, up to ${maxFills} fills)...`);
  console.log(`   Target time range: ${new Date(targetStartTime).toISOString()} to ${new Date(endTime).toISOString()}`);

  let currentEndTime = endTime;
  let requestCount = 0;
  // Start with a wide time window (90 days) to ensure we capture all data
  const initialStartTime = endTime - 90 * 24 * 60 * 60 * 1000;

  while (requestCount < numRequests && allFills.length < maxFills) {
    requestCount++;
    
    try {
      // Use a wide startTime window, but move endTime backwards
      // This ensures we get the most recent 2000 fills up to currentEndTime
      const requestBody = {
        type: "userFillsByTime",
        user: address,
        startTime: initialStartTime, // Always use wide window
        endTime: currentEndTime, // Move backwards each iteration
      };
      
      console.log(`  📡 Request ${requestCount}/${numRequests}: startTime=${new Date(initialStartTime).toISOString()}, endTime=${new Date(currentEndTime).toISOString()}`);

      const response = await axios.post(
        HYPERLIQUID_API_URL,
        requestBody,
        { timeout: 20000 }
      );

      const batchFills = Array.isArray(response.data) 
        ? response.data 
        : response.data?.data || [];

      if (batchFills.length === 0) {
        console.log(`  ⚠️ Batch ${requestCount}: No fills returned - may have reached end of available data`);
        // If we got 0 fills, it might mean there's no data before currentEndTime
        // Try a different approach: check if we can get data with a different time window
        if (requestCount === 1) {
          console.log(`  ⚠️ First request returned 0 fills - this address may not have enough trading history`);
        }
        break;
      }

      // Sort by time to find oldest
      const sortedBatch = batchFills.sort((a: any, b: any) => a.time - b.time);
      const oldestTime = sortedBatch[0].time;
      const newestTime = sortedBatch[sortedBatch.length - 1].time;

      console.log(`  ✅ Batch ${requestCount}: ${batchFills.length} fills (${new Date(oldestTime).toISOString()} to ${new Date(newestTime).toISOString()})`);

      // Add fills to collection (avoid duplicates by checking both time and oid)
      const existingKeys = new Set(allFills.map(f => `${f.time}_${f.oid}`));
      const newFills = batchFills.filter((f: any) => !existingKeys.has(`${f.time}_${f.oid}`));
      
      console.log(`  → New fills: ${newFills.length}, Total: ${allFills.length + newFills.length}`);
      
      // If we're getting duplicates, the API may not support pagination
      if (newFills.length === 0 && batchFills.length > 0) {
        console.log(`  ⚠️ All fills are duplicates - API may not support pagination for this address`);
        console.log(`  ⚠️ This address may only have ${allFills.length} fills available`);
        break;
      }
      
      allFills.push(...newFills);

      // Check if we've reached target time
      if (oldestTime < targetStartTime) {
        console.log(`  ✅ Reached target start time (${days} days ago)`);
        break;
      }
      
      // If we got less than 2000 fills, we've reached the end
      if (batchFills.length < fillsPerRequest) {
        console.log(`  ✅ Reached end of available data (got ${batchFills.length} fills, less than ${fillsPerRequest})`);
        break;
      }
      
      // Also check if we've collected enough data
      if (allFills.length >= maxFills) {
        console.log(`  ✅ Reached max fills limit (${maxFills})`);
        break;
      }

      // Move endTime back to oldest time we got (minus 1ms to avoid overlap)
      // This ensures next request gets older data
      const previousEndTime = currentEndTime;
      currentEndTime = oldestTime - 1;
      console.log(`  → Next endTime: ${new Date(currentEndTime).toISOString()} (moved back ${((previousEndTime - currentEndTime) / 1000 / 60).toFixed(1)} minutes)`);

      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.error(`Error fetching batch ${requestCount}:`, error);
      if (error && typeof error === 'object' && 'response' in error) {
        const axiosError = error as { response?: { data?: unknown; status?: number } };
        console.error(`  Response status: ${axiosError.response?.status}`);
        if (axiosError.response?.data) {
          const errorData = typeof axiosError.response.data === 'string' 
            ? axiosError.response.data 
            : JSON.stringify(axiosError.response.data);
          console.error(`  Response data:`, errorData.substring(0, 200));
        }
      }
      break;
    }
  }

  // Sort all fills by time (newest first, matching API default)
  allFills.sort((a, b) => b.time - a.time);

  const oldestFill = allFills[allFills.length - 1];
  const newestFill = allFills[0];
  const actualDays = oldestFill && newestFill 
    ? (newestFill.time - oldestFill.time) / (1000 * 60 * 60 * 24)
    : 0;

  console.log(`✅ Fetched ${allFills.length} total fills covering ${actualDays.toFixed(1)} days`);
  console.log(`   Time range: ${oldestFill ? new Date(oldestFill.time).toISOString() : 'N/A'} to ${newestFill ? new Date(newestFill.time).toISOString() : 'N/A'}`);

  return allFills;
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
    const leaderboardResponse = await axios.get(LEADERBOARD_URL, {
      timeout: 10000,
    });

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
    let fills: any[] = [];
    let clearinghouseState: any = {};
    const cacheDurationMs = 30 * 60 * 1000; // 30 minutes
    const cachedData = getCachedData(address, cacheDurationMs);
    
    if (cachedData) {
      fills = cachedData.fills || [];
      clearinghouseState = cachedData.clearinghouseState || {};
    } else {
      console.log("📡 Fetching fresh data from API...");
      
      // Fetch address trading data with pagination to get 1 month of data
      fills = await fetchHistoricalFills(address, 30); // Get 30 days of data
      
      // Fetch user state (positions, margin summary)
      const userStateResponse = await axios.post(
        HYPERLIQUID_API_URL,
        {
          type: "clearinghouseState",
          user: address,
        },
        { timeout: 15000 }
      );
      
      // Extract clearinghouse state (direct object)
      clearinghouseState = userStateResponse.data?.data || userStateResponse.data || {};
      
      // Save to cache
      saveCachedData(address, fills, clearinghouseState, leaderboardRow);
    }

    // Extract positions from clearinghouseState
    let positions: any[] = [];
    if (clearinghouseState?.assetPositions && Array.isArray(clearinghouseState.assetPositions)) {
      positions = clearinghouseState.assetPositions
        .map((ap: any) => ap.position)
        .filter((p: any) => p != null);
    } else if (clearinghouseState?.positions && Array.isArray(clearinghouseState.positions)) {
      positions = clearinghouseState.positions;
    }
    
    console.log(`📊 Data summary: ${fills.length} fills, ${positions.length} positions`);

    const addressData: AddressData = {
      fills: fills,
      positions: positions,
      user: {
        marginSummary: clearinghouseState?.marginSummary || undefined,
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
      aiAnalysis = await generateAIAnalysis(address, analysis, enhancedMetrics);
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

