import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data", "addresses");

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export interface CachedAddressData {
  address: string;
  timestamp: number;
  fills: any[];
  clearinghouseState: any;
  leaderboardRow?: any;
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
 * Save data to cache
 */
export function saveCachedData(
  address: string,
  fills: any[],
  clearinghouseState: any,
  leaderboardRow?: any
): void {
  try {
    const filePath = path.join(DATA_DIR, `${address.toLowerCase()}.json`);
    
    // Calculate data range
    let dataRange: CachedAddressData["dataRange"] | undefined;
    if (fills.length > 0) {
      const sortedFills = [...fills].sort((a, b) => a.time - b.time);
      const oldestTime = sortedFills[0].time;
      const newestTime = sortedFills[sortedFills.length - 1].time;
      const days = (newestTime - oldestTime) / (1000 * 60 * 60 * 24);
      
      dataRange = {
        days,
        oldestTime,
        newestTime,
      };
    }
    
    const data: CachedAddressData = {
      address: address.toLowerCase(),
      timestamp: Date.now(),
      fills,
      clearinghouseState,
      leaderboardRow,
      dataRange,
    };
    
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    const rangeInfo = dataRange 
      ? ` (${dataRange.days.toFixed(1)} days, ${fills.length} fills)`
      : ` (${fills.length} fills)`;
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

