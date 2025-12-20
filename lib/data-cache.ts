import fs from "fs";
import path from "path";
import { Fill } from "./types";

const DATA_DIR = path.join(process.cwd(), "data", "addresses");

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export type CacheableObject = Record<string, unknown>;

export interface CachedAddressData {
  address: string;
  timestamp: number;
  fills: Fill[];
  clearinghouseState: CacheableObject;
  leaderboardRow?: CacheableObject;
  dataRange?: {
    days: number;
    oldestTime: number;
    newestTime: number;
  };
}

/**
 * Get cached data for an address
 * Returns null if cache is older than cacheDurationMs (default: 30 minutes)
 */
export function getCachedData(
  address: string,
  cacheDurationMs: number = 30 * 60 * 1000 // 30 minutes default
): CachedAddressData | null {
  try {
    const filePath = path.join(DATA_DIR, `${address.toLowerCase()}.json`);
    if (fs.existsSync(filePath)) {
      const fileContent = fs.readFileSync(filePath, "utf-8");
      const data = JSON.parse(fileContent);
      
      // Check if cache is still valid
      const cacheAge = Date.now() - data.timestamp;
      if (cacheAge > cacheDurationMs) {
        console.log(`⏰ Cache expired for ${address.slice(0, 6)}...${address.slice(-4)} (age: ${Math.round(cacheAge / 1000 / 60)} minutes)`);
        return null;
      }
      
      const rangeInfo = data.dataRange
        ? ` (${data.dataRange.days.toFixed(1)} days, ${data.fills?.length || 0} fills)`
        : ` (${data.fills?.length || 0} fills)`;
      console.log(`✅ Using cached data for ${address.slice(0, 6)}...${address.slice(-4)}${rangeInfo}`);
      return data;
    }
  } catch (error) {
    console.error(`Error reading cached data for ${address}:`, error);
  }
  return null;
}

/**
 * Get cached data regardless of age (no TTL check).
 * Useful for merging previously saved fills when refreshing.
 */
export function getCachedDataAnyAge(address: string): CachedAddressData | null {
  try {
    const filePath = path.join(DATA_DIR, `${address.toLowerCase()}.json`);
    if (fs.existsSync(filePath)) {
      const fileContent = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(fileContent);
    }
  } catch (error) {
    console.error(`Error reading cached data (any age) for ${address}:`, error);
  }
  return null;
}

/**
 * Merge newly-fetched fills with existing cached fills while avoiding duplicates.
 * Deduplication key prefers time + oid, falling back to time alone.
 */
export function mergeFills(existingFills: Fill[] = [], newFills: Fill[] = []): Fill[] {
  const deduped = new Map<string, Fill>();

  for (const fill of [...existingFills, ...newFills]) {
    if (!fill) continue;
    const key = `${fill.time ?? "na"}_${fill.oid ?? "na"}`;
    if (!deduped.has(key)) {
      deduped.set(key, fill);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
}

/**
 * Save data to cache
 */
export function saveCachedData(
  address: string,
  fills: Fill[],
  clearinghouseState: CacheableObject,
  leaderboardRow?: CacheableObject
): void {
  try {
    const filePath = path.join(DATA_DIR, `${address.toLowerCase()}.json`);
    const existingData = fs.existsSync(filePath)
      ? (JSON.parse(fs.readFileSync(filePath, "utf-8")) as CachedAddressData)
      : null;

    // Merge fills to keep historical data while avoiding duplicates
    const mergedFills = mergeFills(existingData?.fills, fills);
    
    // Calculate data range
    let dataRange: CachedAddressData["dataRange"] | undefined;
    if (mergedFills.length > 0) {
      const timeValues = mergedFills
        .map((f) => f.time)
        .filter((t): t is number => typeof t === "number")
        .sort((a, b) => a - b);

      if (timeValues.length > 0) {
        const oldestTime = timeValues[0];
        const newestTime = timeValues[timeValues.length - 1];
        const days = (newestTime - oldestTime) / (1000 * 60 * 60 * 24);
      
        dataRange = {
          days,
          oldestTime,
          newestTime,
        };
      }
    }
    
    const data: CachedAddressData = {
      address: address.toLowerCase(),
      timestamp: Date.now(),
      fills: mergedFills,
      clearinghouseState: Object.keys(clearinghouseState || {}).length
        ? clearinghouseState
        : existingData?.clearinghouseState || {},
      leaderboardRow: leaderboardRow ?? existingData?.leaderboardRow,
      dataRange,
    };
    
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    const rangeInfo = dataRange 
      ? ` (${dataRange.days.toFixed(1)} days, ${mergedFills.length} fills)`
      : ` (${mergedFills.length} fills)`;
    console.log(`💾 Saved data cache for ${address.slice(0, 6)}...${address.slice(-4)}${rangeInfo}`);
  } catch (error) {
    console.error(`Error saving cached data for ${address}:`, error);
  }
}

/**
 * Check if cached data exists
 */
export function hasCachedData(address: string): boolean {
  const filePath = path.join(DATA_DIR, `${address.toLowerCase()}.json`);
  return fs.existsSync(filePath);
}

