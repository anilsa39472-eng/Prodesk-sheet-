
export type CellValue = string | number | null;

export interface CellData {
  value: CellValue;
  computedValue?: CellValue;
  format?: {
    bold?: boolean;
    italic?: boolean;
    color?: string;
    bg?: string;
    align?: 'left' | 'center' | 'right';
  };
}

export type SheetData = Record<string, CellData>; // key format: "col-row" e.g. "A-1"

export type UserPlan = 'free' | 'student' | 'premium' | 'lifetime';
export type VerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type CurrencyCode = 'INR' | 'USD' | 'EUR';

export interface User {
  id: string; // Supabase user ID (UUID)
  email: string;
  role: 'owner' | 'user'; // Custom role stored in a profiles table
  plan: UserPlan; // Custom plan stored in a profiles table
  deviceId?: string; // Stored in local storage for current device ID
  trustedDevices?: string[]; // Array of device IDs from which the user has logged in
  studentIdUrl?: string; // Custom field for student verification
  verificationStatus?: VerificationStatus; // Custom field for student verification
  bannedUntil?: number; // timestamp, custom field
  email_confirmed_at?: string; // From Supabase auth.users
  currency?: CurrencyCode; // Added currency preference to user profile
}

export interface SheetState {
  data: SheetData;
  activeCell: { col: number; row: number } | null;
  selection: { start: { col: number; row: number }; end: { col: number; row: number } } | null;
  fillRange: { start: { col: number; row: number }; end: { col: number; row: number } } | null;
  columnWidths: Record<number, number>;
  rowHeights: Record<number, number>;
}

export enum MenuType {
  EDIT = 'Edit',
  INSERT = 'Insert',
  LAYOUT = 'Layout',
  DATA = 'Data',
  VIEW = 'View',
  FUNCTIONS = 'Functions',
  AI_TOOLS = 'AI Tools',
  SETTINGS = 'Settings',
  OWNER = 'Owner Settings'
}