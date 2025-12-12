# Hyperliquid Leaderboard Analysis

A Next.js web application that analyzes top traders from the Hyperliquid leaderboard to understand their trading patterns, coin preferences, strategies, and weaknesses.

## Features

- **Leaderboard Dashboard**: View top 20 traders sorted by 7D or 30D PnL
- **Individual Trader Analysis**: Deep dive into each trader's:
  - Trading style (scalper, day trader, swing trader, etc.)
  - Coin preferences and performance
  - Win rates and profitability metrics
  - Trading patterns and strategies
  - Risk areas and weaknesses
- **Aggregate Analysis**: Insights across all top traders:
  - Most popular coins
  - Average trading styles
  - Common strategies
  - Market trends

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm, yarn, pnpm, or bun
- OpenAI API key (optional, for AI-powered analysis)

### Installation

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables (optional, for AI analysis):
```bash
cp .env.local.example .env.local
# Edit .env.local and add your OpenAI API key
```

3. Run the development server:
```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000) in your browser

### AI Analysis Setup

The app includes AI-powered deep analysis similar to PANews articles. To enable this feature:

1. Get an OpenAI API key from [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Add it to `.env.local` as `OPENAI_API_KEY=your_key_here`
3. The AI analysis will automatically be generated for each address

**Note**: If no API key is provided, the app will still work with statistical analysis only. AI analysis is optional and gracefully degrades if unavailable.

## Project Structure

```
hl-leaderbook/
├── app/
│   ├── api/
│   │   ├── leaderboard/route.ts      # Fetch leaderboard data
│   │   ├── address/[address]/route.ts # Fetch individual address data
│   │   └── analyze/route.ts           # Aggregate analysis endpoint
│   ├── address/[address]/page.tsx     # Individual trader analysis page
│   ├── analysis/page.tsx              # Aggregate analysis page
│   ├── layout.tsx                    # Root layout
│   └── page.tsx                       # Main dashboard
├── lib/
│   ├── analyzer.ts                    # Trading analysis logic
│   └── types.ts                       # TypeScript type definitions
└── components/                        # Reusable UI components
```

## API Endpoints

### `/api/leaderboard`
Fetches top traders from Hyperliquid leaderboard
- Query params: `limit` (default: 20), `sortBy` ("week" or "month")

### `/api/address/[address]`
Fetches detailed trading data for a specific address
- Returns: fills, positions, margin summary

### `/api/analyze`
Performs comprehensive analysis on top traders
- Query params: `limit` (default: 20), `sortBy` ("week" or "month")
- Returns: Complete analysis including trading styles, coin preferences, strategies, and weaknesses

## Data Sources

- **Leaderboard**: `https://stats-data.hyperliquid.xyz/Mainnet/leaderboard`
- **Address Data**: `https://api.hyperliquid.xyz/info`

## Technologies Used

- **Next.js 16** - React framework with App Router
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **Recharts** - Data visualization
- **Axios** - HTTP client

## Analysis Features

### Enhanced Statistical Analysis
- **Trading Style Detection**: Analyzes holding periods, leverage usage, and trade frequency
  - Classifies traders as: Scalper, Day Trader, Swing Trader, Position Trader, or Mixed
- **Profit/Loss Ratio**: Calculates average profit vs average loss ratio
- **Holding Period Analysis**: Compares holding periods for winning vs losing trades
  - Identifies "hold losers, sell winners" pattern
- **Leverage Analysis**: Tracks leverage usage over time, detects escalation patterns
- **Coin Concentration**: Calculates Herfindahl index for diversification analysis
- **Directional Bias**: Analyzes long/short ratio per coin, identifies "dead bull" or "dead bear" patterns

### Coin Analysis
- Identifies most traded coins by volume
- Calculates win rates and PnL per coin
- Highlights best and worst performing coins

### Strategy Insights
- Detects trading patterns (high frequency, coin concentration, etc.)
- Analyzes long/short ratios
- Identifies common strategies across top traders
- Detects leverage escalation and risk patterns

### Weakness Analysis
- Identifies worst performing coins
- Calculates average loss sizes and max drawdowns
- Highlights risk areas and common mistakes

### AI-Powered Deep Analysis (Optional)
- Generates narrative summaries in the style of PANews articles
- Creates trading style profiles with memorable nicknames
- Provides comprehensive assessments and actionable insights
- Highlights key lessons for other traders
- Requires OpenAI API key (see setup instructions above)

## Development

### Build for Production

```bash
npm run build
npm start
```

### Linting

```bash
npm run lint
```

## Notes

- API rate limiting: The analyze endpoint includes delays between requests to avoid rate limiting
- Data freshness: Leaderboard data is fetched in real-time from Hyperliquid APIs
- Error handling: The app gracefully handles API failures and missing data

## License

MIT
