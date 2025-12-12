import { NextResponse } from "next/server";
import axios from "axios";
import { AddressData } from "@/lib/types";

const HYPERLIQUID_API_URL = "https://api.hyperliquid.xyz/info";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params;

    if (!address || !address.startsWith("0x")) {
      return NextResponse.json(
        { error: "Invalid address format" },
        { status: 400 }
      );
    }

    // Fetch user fills (trading history)
    const fillsResponse = await axios.post(HYPERLIQUID_API_URL, {
      type: "userFills",
      user: address,
    });

    // Fetch user state (positions, margin summary)
    const userStateResponse = await axios.post(HYPERLIQUID_API_URL, {
      type: "clearinghouseState",
      user: address,
    });

    // Fix: Hyperliquid API returns fills as direct array, not nested in data.data
    const fills = Array.isArray(fillsResponse.data) 
      ? fillsResponse.data 
      : fillsResponse.data?.data || [];
    
    // Fix: clearinghouseState returns data directly, and positions are in assetPositions
    const userState = userStateResponse.data?.data || userStateResponse.data || {};
    
    // Extract positions from assetPositions array
    let positions: any[] = [];
    if (userState.assetPositions && Array.isArray(userState.assetPositions)) {
      positions = userState.assetPositions
        .map((ap: any) => ap.position)
        .filter((p: any) => p != null);
    } else if (userState.positions && Array.isArray(userState.positions)) {
      positions = userState.positions;
    }

    const addressData: AddressData = {
      fills: fills,
      positions: positions,
      user: {
        marginSummary: userState.marginSummary || undefined,
      },
    };

    return NextResponse.json(addressData);
  } catch (error: unknown) {
    console.error("Error fetching address data:", error);
    
    // Handle specific error cases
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
      { error: "Failed to fetch address data", details: errorMessage },
      { status: 500 }
    );
  }
}

