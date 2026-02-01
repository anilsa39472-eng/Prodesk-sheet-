
import { CurrencyCode } from "./types";

export const INITIAL_ROWS = 100000;
export const INITIAL_COLS = 26; // A-Z
export const DEFAULT_COL_WIDTH = 120;
export const DEFAULT_ROW_HEIGHT = 32;

export const BAN_DURATION_MS = 24 * 60 * 60 * 1000; // 24 Hours

export const BASIC_FORMULAS = ['SUM', 'AVERAGE', 'IF', 'COUNT'];

export const SUPPORTED_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR'];
export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export const PRICING = {
  student: {
    INR: { amount: 9900, label: '₹99' }, // 99 INR = 9900 paise
    USD: { amount: 150, label: '$1.50' },  // $1.50 = 150 cents
    EUR: { amount: 140, label: '€1.40' },  // €1.40 = 140 cents
    description: 'Student Verification Required'
  },
  premium: {
    INR: { amount: 14900, label: '₹149' }, // 149 INR = 14900 paise
    USD: { amount: 250, label: '$2.50' },  // $2.50 = 250 cents
    EUR: { amount: 230, label: '€2.30' },  // €2.30 = 230 cents
    description: 'Instant Unlimited Access'
  }
};

// Razorpay Key: In a real production app, this MUST be loaded from an environment variable.
// For multi-currency, Razorpay needs to be configured for each currency or use a dynamic key.
// Here we assume a single key for simplicity, but you might need different keys or a backend proxy.
export const RAZORPAY_KEY = process.env.REACT_APP_RAZORPAY_KEY || 'rzp_test_mockkey';

// Supabase Configuration
export const SUPABASE_URL = process.env.REACT_APP_SUPABASE_URL || 'https://your-supabase-url.supabase.co';
export const SUPABASE_ANON_KEY = process.env.REACT_APP_SUPABASE_ANON_KEY || 'your-anon-key-here';

// Supabase Table Names
export const PROFILES_TABLE = 'profiles';
export const SHEETS_TABLE = 'sheets';

// Owner UID for strict Role-Based Access Control
export const OWNER_UID = process.env.REACT_APP_OWNER_UID || 'a1b2c3d4-e5f6-7890-1234-567890abcdef'; // Placeholder UUID

export const PLAN_PERMISSIONS = {
  free: {
    formulas: BASIC_FORMULAS,
    ai: false,
    offline: false,
    deviceLimit: 1
  },
  student: {
    formulas: 'all',
    ai: true,
    offline: false,
    deviceLimit: 1
  },
  premium: {
    formulas: 'all',
    ai: true,
    offline: false,
    deviceLimit: 1
  },
  lifetime: { // Owner
    formulas: 'all',
    ai: true,
    offline: true,
    deviceLimit: 999
  }
};

export const getColumnName = (index: number): string => {
  let name = '';
  while (index >= 0) {
    name = String.fromCharCode((index % 26) + 65) + name;
    index = Math.floor(index / 26) - 1;
  }
  return name;
};

export const parseCellReference = (ref: string): { col: number; row: number } | null => {
  const match = ref.match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  const colName = match[1];
  const row = parseInt(match[2], 10) - 1;
  let col = 0;
  for (let i = 0; i < colName.length; i++) {
    col = col * 26 + (colName.charCodeAt(i) - 64);
  }
  return { col: col - 1, row };
};