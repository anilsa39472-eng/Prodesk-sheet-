
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { SheetState, User, MenuType, SheetData, UserPlan, CellData, CurrencyCode } from './types';
import { 
  INITIAL_ROWS, INITIAL_COLS, PLAN_PERMISSIONS, BASIC_FORMULAS, BAN_DURATION_MS, PRICING, RAZORPAY_KEY, getColumnName,
  SUPPORTED_CURRENCIES, DEFAULT_CURRENCY
} from './constants';
import { db } from './services/db';
import TopMenu from './components/TopMenu';
import { Toolbar } from './components/Toolbar';
import { VirtualGrid } from './components/VirtualGrid';
import { analyzeSheetData, generateFormulas } from './services/ai';
import { formulaEngine } from './services/formulaEngine';

declare global {
  interface Window {
    Razorpay: any;
  }
}

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [otp, setOtp] = useState('');
  const [showOtp, setShowOtp] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [selectedPlan, setSelectedPlan] = useState<UserPlan>('free');
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSynced, setLastSynced] = useState<string>('Never');
  
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiToolActive, setAiToolActive] = useState<'analysis' | 'formula' | null>(null); // State for AI tool modal

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [activeView, setActiveView] = useState<'sheet' | 'owner'>('sheet');
  const [authError, setAuthError] = useState<string | null>(null);

  const [idFile, setIdFile] = useState<string | null>(null);
  
  // Grid State
  const [sheetState, setSheetState] = useState<SheetState>({
    data: {}, activeCell: null, selection: null, fillRange: null, columnWidths: {}, rowHeights: {}
  });

  // History State
  const [history, setHistory] = useState<SheetData[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [timeRemaining, setTimeRemaining] = useState<number>(0);

  // Initialize and load user/data
  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      try {
        const session = await db.getSession();
        if (session) {
          setUser(session);
          setSelectedCurrency(session.currency || DEFAULT_CURRENCY); // Set currency from user profile
          const data = await db.fetchSheetData(session.id);
          formulaEngine.loadData(data);
          setSheetState(prev => ({ ...prev, data }));
          setHistory([data]);
          setHistoryIndex(0);
          setLastSynced(new Date().toLocaleTimeString());
        }
      } catch (error) {
        console.error("Initialization error:", error);
        setAuthError("Failed to initialize. Please try logging in again.");
        await db.clearSession(); // Force logout on severe init error
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, []);

  // Timer for banned users
  useEffect(() => {
    let interval: number;
    if (user?.bannedUntil && user.bannedUntil > Date.now()) {
      interval = window.setInterval(() => {
        const remaining = (user.bannedUntil || 0) - Date.now();
        if (remaining <= 0) {
          setTimeRemaining(0);
          setUser(prev => prev ? { ...prev, bannedUntil: undefined } : null);
        } else {
          setTimeRemaining(remaining);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [user]);

  // Auto-save sheet data to Supabase
  useEffect(() => {
    if (user && Object.keys(sheetState.data).length > 0) {
      const timeout = setTimeout(async () => {
        setIsSaving(true);
        try {
          await db.saveSheetData(user.id, sheetState.data);
          setLastSynced(new Date().toLocaleTimeString());
        } catch (error) {
          console.error("Failed to save sheet data:", error);
          // Potentially show a user-facing error or retry mechanism
        } finally {
          setIsSaving(false);
        }
      }, 2000); // Debounce save by 2 seconds
      return () => clearTimeout(timeout);
    }
  }, [sheetState.data, user]);

  const saveToHistory = useCallback((newData: SheetData) => {
    setHistory(prev => {
      const newHistory = prev.slice(0, historyIndex + 1);
      newHistory.push(newData);
      if (newHistory.length > 20) newHistory.shift();
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, 19));
  }, [historyIndex]);

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const prevData = history[historyIndex - 1];
      setSheetState(prev => ({ ...prev, data: prevData }));
      setHistoryIndex(historyIndex - 1);
      formulaEngine.loadData(prevData);
    }
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextData = history[historyIndex + 1];
      setSheetState(prev => ({ ...prev, data: nextData }));
      setHistoryIndex(historyIndex + 1);
      formulaEngine.loadData(nextData);
    }
  }, [history, historyIndex]);

  const handlePayment = useCallback((plan: 'student' | 'premium') => {
    if (!user) return;

    // Use the currency from the user object if available, otherwise the selected one (e.g., if user is null during a test scenario)
    const currency = user.currency || selectedCurrency || DEFAULT_CURRENCY;
    const planDetails = PRICING[plan];
    const amountInSmallestUnit = planDetails[currency].amount; // Amount is in smallest currency unit (e.g., cents for USD, paise for INR)
    const label = planDetails[currency].label;

    const options = {
      key: RAZORPAY_KEY,
      amount: amountInSmallestUnit, // Amount in paise/cents
      currency: currency,
      name: "ProDesk Sheet",
      description: `Upgrade to ${plan} plan - ${label} ${currency}`,
      handler: async function (response: any) {
        // In a real app, this handler would send a server-side verification request
        // For this frontend-only app, we'll simulate success and update the profile directly.
        try {
          const updatedUser = await db.upgradeUserPlan(user.email, plan);
          if (updatedUser) {
            setUser(updatedUser);
            setShowUpgradeModal(false);
            alert(`Successfully upgraded to ${plan}!`);
          }
        } catch (error) {
          console.error("Payment plan update failed:", error);
          alert("Payment successful, but failed to update your plan. Please contact support.");
        }
      },
      prefill: { email: user.email },
      theme: { color: "#3B82F6" }
    };
    const rzp = new window.Razorpay(options);
    rzp.open();
  }, [user, selectedCurrency]); // Add selectedCurrency to dependencies

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsLoading(true);

    try {
      if (authMode === 'signup') {
        const { user: signedUpUser, error } = await db.signUpUser(authEmail, authPass, selectedPlan, selectedCurrency);
        if (error) throw new Error(error);
        
        setUser(signedUpUser);
        const { error: otpError } = await db.sendOtp(authEmail);
        if (otpError) throw new Error(`Signup successful, but failed to send OTP: ${otpError}`);
        setShowOtp(true);

      } else { // Login mode
        const { user: authenticatedUser, error } = await db.authenticateUser(authEmail, authPass);
        if (error) throw new Error(error);

        const currentDeviceId = db.getDeviceId();
        const deviceCheck = await db.checkDeviceLimit(authenticatedUser!.id, currentDeviceId); // Use user ID for device check
        if (deviceCheck.requiresOtp) {
          const { error: otpError } = await db.sendOtp(authEmail);
          if (otpError) throw new Error(`Login successful, but failed to send OTP: ${otpError}`);
          setShowOtp(true);
          setUser(authenticatedUser);
        } else {
          await completeLogin(authenticatedUser!);
        }
      }
    } catch (error: any) {
      setAuthError(error.message || "An unknown authentication error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  const verifyAndLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsLoading(true);

    try {
      if (!user) throw new Error("No user context for OTP verification.");

      const { user: verifiedUser, error } = await db.verifyOtp(authEmail, otp);
      if (error) throw new Error(error);

      if (verifiedUser) {
        await db.registerDevice(verifiedUser.id, db.getDeviceId());
        await completeLogin(verifiedUser);
      } else {
        throw new Error("OTP verification failed. Please try again.");
      }
    } catch (error: any) {
      setAuthError(error.message || "An unknown OTP verification error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  const completeLogin = async (loggedInUser: User) => {
    try {
      const sessionUser = await db.getSession();
      if (!sessionUser) throw new Error("Failed to retrieve user session after login.");

      const userWithDeviceId: User = { ...sessionUser, deviceId: db.getDeviceId() };
      setUser(userWithDeviceId);
      setSelectedCurrency(userWithDeviceId.currency || DEFAULT_CURRENCY);
      
      const data = await db.fetchSheetData(sessionUser.id);
      formulaEngine.loadData(data);
      setSheetState(prev => ({ ...prev, data }));
      setHistory([data]);
      setHistoryIndex(0);
      setShowOtp(false);
      setLastSynced(new Date().toLocaleTimeString());
    } catch (error: any) {
      console.error("Complete login process failed:", error);
      setAuthError(error.message || "Failed to finalize login. Please try again.");
      await db.clearSession(); // Force logout if completion fails
    }
  };

  const handleCurrencyChange = useCallback(async (currency: CurrencyCode) => {
    if (user) {
      const updatedUser = await db.updateUserCurrency(user.id, currency);
      if (updatedUser) {
        setUser(updatedUser);
        setSelectedCurrency(currency);
      }
    } else {
      setSelectedCurrency(currency); // For pre-login currency selection
    }
  }, [user]);

  const handleLogout = async () => {
    setIsLoading(true); // Indicate logout is in progress
    await db.clearSession();
    setUser(null);
    setShowOtp(false);
    setActiveView('sheet');
    setSheetState(prev => ({ ...prev, data: {}, activeCell: null, selection: null, fillRange: null }));
    setHistory([]);
    setHistoryIndex(-1);
    formulaEngine.loadData({}); // Clear engine
    setIsLoading(false); // End loading
  };

  const handleCellChange = useCallback((col: number, row: number, value: string) => {
    setSheetState(prev => {
      const newData = { ...prev.data };
      
      const updates = formulaEngine.setCell(col, row, value);
      
      const oldCell = newData[`${col}-${row}`] || { value: null };
      newData[`${col}-${row}`] = { 
        ...oldCell, 
        value, 
        computedValue: updates[`${col}-${row}`] || value 
      };

      Object.entries(updates).forEach(([key, computedVal]) => {
        if (key !== `${col}-${row}`) {
           const depCell = newData[key];
           if (depCell) {
             newData[key] = { ...depCell, computedValue: computedVal };
           }
        }
      });
      
      saveToHistory(newData);
      return { ...prev, data: newData };
    });
  }, [saveToHistory]);

  const handleFormatChange = useCallback((key: keyof NonNullable<CellData['format']>, value: any) => {
    setSheetState(prev => {
      if (!prev.activeCell) return prev;
      const { col, row } = prev.activeCell;
      const cellKey = `${col}-${row}`;
      const newData = { ...prev.data };
      
      const currentCell = newData[cellKey] || { value: null };
      const currentFormat = currentCell.format || {};
      
      newData[cellKey] = {
        ...currentCell,
        format: {
          ...currentFormat,
          [key]: value
        }
      };
      
      saveToHistory(newData);
      return { ...prev, data: newData };
    });
  }, [saveToHistory]);

  const handleFillRange = useCallback((start: {col: number, row: number}, end: {col: number, row: number}) => {
    setSheetState(prev => {
      const newData = { ...prev.data };
      const sourceKey = `${start.col}-${start.row}`;
      const sourceCell = newData[sourceKey];
      if (!sourceCell) return prev;

      const sourceValue = sourceCell.value?.toString() || '';
      const sourceFormat = sourceCell.format;
      
      const minCol = Math.min(start.col, end.col);
      const maxCol = Math.max(start.col, end.col);
      const minRow = Math.min(start.row, end.row);
      const maxRow = Math.max(start.row, end.row);

      const batchUpdates: {col: number, row: number, value: string}[] = [];

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          if (c === start.col && r === start.row) continue;

          let newValue = sourceValue;
          
          const numValue = parseFloat(sourceValue);
          if (!isNaN(numValue) && !sourceValue.startsWith('=')) {
            const diff = (r - start.row) + (c - start.col); // Simple linear progression
            newValue = (numValue + diff).toString();
          }

          batchUpdates.push({ col: c, row: r, value: newValue });
          
          newData[`${c}-${r}`] = { 
            value: newValue, 
            computedValue: newValue, // Placeholder
            format: { ...sourceFormat } 
          };
        }
      }

      const engineUpdates = formulaEngine.setCells(batchUpdates);

      Object.entries(engineUpdates).forEach(([key, computedVal]) => {
          if (newData[key]) {
              newData[key] = { ...newData[key], computedValue: computedVal };
          }
      });
      
      saveToHistory(newData);
      return { ...prev, data: newData, fillRange: null };
    });
  }, [saveToHistory]);

  const handleInsertRow = useCallback((above: boolean) => {
    if (!sheetState.activeCell) return;
    setSheetState(prev => {
      const { row: activeRow } = prev.activeCell!;
      const newData: SheetData = {};
      const newHistoryData: SheetData = {}; // For formulaEngine.addRows

      Object.entries(prev.data).forEach(([key, cell]) => {
        const [colStr, rowStr] = key.split('-');
        const col = parseInt(colStr);
        let row = parseInt(rowStr);

        if (above) {
          if (row >= activeRow) {
            newData[`${col}-${row + 1}`] = cell;
            newHistoryData[`${col}-${row + 1}`] = cell;
          } else {
            newData[key] = cell;
            newHistoryData[key] = cell;
          }
        } else { // Insert below
          if (row > activeRow) {
            newData[`${col}-${row + 1}`] = cell;
            newHistoryData[`${col}-${row + 1}`] = cell;
          } else {
            newData[key] = cell;
            newHistoryData[key] = cell;
          }
        }
      });

      formulaEngine.addRows(above ? activeRow : activeRow + 1, 1, INITIAL_COLS);
      saveToHistory(newData);
      return { ...prev, data: newData, activeCell: { col: prev.activeCell.col, row: above ? activeRow : activeRow + 1 } };
    });
  }, [sheetState.activeCell, saveToHistory]);

  const handleDeleteRow = useCallback(() => {
    if (!sheetState.activeCell) return;
    setSheetState(prev => {
      const { row: activeRow } = prev.activeCell!;
      const newData: SheetData = {};
      
      Object.entries(prev.data).forEach(([key, cell]) => {
        const [colStr, rowStr] = key.split('-');
        const col = parseInt(colStr);
        let row = parseInt(rowStr);

        if (row === activeRow) {
          // Skip this row
        } else if (row > activeRow) {
          newData[`${col}-${row - 1}`] = cell;
        } else {
          newData[key] = cell;
        }
      });
      formulaEngine.removeRows(activeRow, 1);
      saveToHistory(newData);
      return { ...prev, data: newData, activeCell: null };
    });
  }, [sheetState.activeCell, saveToHistory]);

  const handleInsertColumn = useCallback((left: boolean) => {
    if (!sheetState.activeCell) return;
    setSheetState(prev => {
      const { col: activeCol } = prev.activeCell!;
      const newData: SheetData = {};

      Object.entries(prev.data).forEach(([key, cell]) => {
        const [colStr, rowStr] = key.split('-');
        let col = parseInt(colStr);
        const row = parseInt(rowStr);

        if (left) {
          if (col >= activeCol) {
            newData[`${col + 1}-${row}`] = cell;
          } else {
            newData[key] = cell;
          }
        } else { // Insert right
          if (col > activeCol) {
            newData[`${col + 1}-${row}`] = cell;
          } else {
            newData[key] = cell;
          }
        }
      });

      formulaEngine.addColumns(left ? activeCol : activeCol + 1, 1, INITIAL_ROWS);
      saveToHistory(newData);
      return { ...prev, data: newData, activeCell: { col: left ? activeCol : activeCol + 1, row: prev.activeCell.row } };
    });
  }, [sheetState.activeCell, saveToHistory]);

  const handleDeleteColumn = useCallback(() => {
    if (!sheetState.activeCell) return;
    setSheetState(prev => {
      const { col: activeCol } = prev.activeCell!;
      const newData: SheetData = {};
      
      Object.entries(prev.data).forEach(([key, cell]) => {
        const [colStr, rowStr] = key.split('-');
        let col = parseInt(colStr);
        const row = parseInt(rowStr);

        if (col === activeCol) {
          // Skip this column
        } else if (col > activeCol) {
          newData[`${col - 1}-${row}`] = cell;
        } else {
          newData[key] = cell;
        }
      });
      formulaEngine.removeColumns(activeCol, 1);
      saveToHistory(newData);
      return { ...prev, data: newData, activeCell: null };
    });
  }, [sheetState.activeCell, saveToHistory]);


  const handleMenuClick = useCallback((menu: MenuType, subItem?: string) => {
    if (!user) return;
    
    // Owner Menu Toggle
    if (menu === MenuType.OWNER) { 
      setActiveView(activeView === 'owner' ? 'sheet' : 'owner'); 
      return; 
    }

    const permissions = PLAN_PERMISSIONS[user.plan];

    // AI Tools and Functions Checks
    if (menu === MenuType.AI_TOOLS && !permissions.ai) { 
      setShowUpgradeModal(true); 
      return; 
    }
    if (menu === MenuType.FUNCTIONS && permissions.formulas !== 'all') { 
      setShowUpgradeModal(true); 
      return; 
    }

    // Handle specific menu actions
    if (menu === MenuType.INSERT) {
      if (subItem === 'Row Above') handleInsertRow(true);
      else if (subItem === 'Row Below') handleInsertRow(false);
      else if (subItem === 'Column Left') handleInsertColumn(true);
      else if (subItem === 'Column Right') handleInsertColumn(false);
    } else if (menu === MenuType.AI_TOOLS) {
        if (subItem === 'Data Summary' || subItem === 'Trend Analysis') {
            setAiToolActive('analysis');
            setAiResponse(null); // Clear previous AI response
            setAiPrompt(subItem === 'Data Summary' ? 'Summarize the data' : 'Analyze trends in the data');
        } else if (subItem === 'Auto Formula') {
            setAiToolActive('formula');
            setAiResponse(null);
            setAiPrompt(''); // Clear prompt for new formula request
        }
    } else if (menu === MenuType.EDIT) {
      if (subItem === 'Undo') handleUndo();
      else if (subItem === 'Redo') handleRedo();
      // Add more edit actions like cut/copy/paste here later
    }

  }, [user, activeView, handleInsertRow, handleInsertColumn, handleUndo, handleRedo]);

  const handleAnalyzeData = useCallback(async () => {
    if (!aiPrompt) return;
    setIsAiLoading(true);
    setAiResponse(await analyzeSheetData(sheetState.data, aiPrompt));
    setIsAiLoading(false);
  }, [sheetState.data, aiPrompt]);

  const handleGenerateFormula = useCallback(async () => {
    if (!aiPrompt || !sheetState.activeCell) return;
    setIsAiLoading(true);
    const formula = await generateFormulas(aiPrompt);
    setAiResponse(`Generated formula: ${formula}`);
    handleCellChange(sheetState.activeCell.col, sheetState.activeCell.row, formula);
    setIsAiLoading(false);
    setAiToolActive(null); // Close after applying formula
  }, [aiPrompt, sheetState.activeCell, handleCellChange]);

  const formatTime = (ms: number) => {
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (isLoading) return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950">
      <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
      <p className="text-slate-400 font-medium">Booting ProDesk...</p>
    </div>
  );

  if (user && user.bannedUntil && user.bannedUntil > Date.now()) return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 px-6 text-center">
      <div className="w-24 h-24 bg-red-600/20 border border-red-600/30 rounded-full flex items-center justify-center mb-8">
        <svg className="w-12 h-12 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636" />
        </svg>
      </div>
      <h1 className="text-3xl font-bold text-white mb-2 uppercase tracking-tight">Security Lockdown</h1>
      <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl mb-8">
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Access Resumes in</p>
        <p className="text-6xl font-mono font-bold text-red-500">{formatTime(timeRemaining)}</p>
      </div>
      <button onClick={handleLogout} className="text-slate-500 hover:text-white text-sm underline underline-offset-4">Sign Out</button>
    </div>
  );

  if (user && user.plan === 'student' && user.verificationStatus !== 'approved') return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 px-4">
      <div className="w-full max-w-lg p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl relative">
        <div className="absolute top-4 right-4">
          <span className="px-2 py-1 bg-amber-500/10 text-amber-500 text-[9px] font-bold rounded uppercase">Status: {user.verificationStatus}</span>
        </div>
        <div className="flex items-center gap-4 mb-8">
           <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center text-white font-black">ST</div>
           <div>
             <h2 className="text-xl font-bold text-white tracking-tight">Student Verification</h2>
             <p className="text-slate-500 text-sm">Upload proof of study for {PRICING.student[user.currency || DEFAULT_CURRENCY].label} access.</p>
           </div>
        </div>
        {user.verificationStatus === 'pending' ? (
          <div className="text-center py-10">
             <h3 className="text-lg font-bold text-white mb-2">Awaiting Approval</h3>
             <p className="text-slate-400 text-sm mb-8">Verification usually takes &lt; 2 hours.</p>
             <button onClick={handleLogout} className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold transition-all">Sign Out</button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="p-8 border-2 border-dashed border-slate-700 rounded-2xl flex flex-col items-center justify-center gap-4 bg-slate-800/20 cursor-pointer" onClick={() => document.getElementById('file-upload')?.click()}>
              {idFile ? <img src={idFile} className="max-h-48 rounded-lg shadow-xl" alt="Student ID" /> : <span className="text-slate-500 text-sm font-medium">Click to upload Student ID</span>}
              <input id="file-upload" type="file" hidden accept="image/*" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = (ev) => setIdFile(ev.target?.result as string);
                  reader.readAsDataURL(file);
                }
              }} />
            </div>
            <button disabled={!idFile} onClick={async () => { if (!idFile || !user) return; const updatedUser: User = { ...user, studentIdUrl: idFile, verificationStatus: 'pending' }; setUser(updatedUser); await db.saveUserProfile(updatedUser); }} className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 text-white font-bold rounded-2xl transition-all shadow-lg">Submit ID</button>
          </div>
        )}
      </div>
    </div>
  );

  if (!user || showOtp) return (
    <div className="flex items-center justify-center min-h-screen bg-slate-950 px-4">
      <div className="w-full max-w-md p-8 bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-indigo-600" />
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl flex items-center justify-center text-3xl font-black text-white shadow-xl mb-4">P</div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">ProDesk Sheet</h1>
          <p className="text-slate-500 text-sm mt-1">High-Performance Grid Engine</p>
        </div>
        
        {authError && (
          <div className="bg-red-500/20 text-red-300 border border-red-500/30 text-sm p-3 rounded-lg mb-4 text-center">
            {authError}
          </div>
        )}

        {!showOtp ? (
          <>
            <div className="flex justify-center mb-6">
              <button 
                onClick={() => setAuthMode('login')} 
                className={`px-5 py-2 text-sm font-bold rounded-l-xl transition-all ${authMode === 'login' ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
              >
                Sign In
              </button>
              <button 
                onClick={() => setAuthMode('signup')} 
                className={`px-5 py-2 text-sm font-bold rounded-r-xl transition-all ${authMode === 'signup' ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-4">
              <input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all" placeholder="Email Address" required />
              <input type="password" value={authPass} onChange={e => setAuthPass(e.target.value)} className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all" placeholder="Password" required />
              
              {authMode === 'signup' && (
                <>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    {(['free', 'student', 'premium'] as UserPlan[]).map(plan => (
                      <button key={plan} type="button" onClick={() => setSelectedPlan(plan)} className={`px-2 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${selectedPlan === plan ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>{plan}</button>
                    ))}
                  </div>
                  <div className="relative mt-4">
                    <select
                      value={selectedCurrency}
                      onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                      className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none pr-10"
                      aria-label="Select Currency"
                    >
                      {SUPPORTED_CURRENCIES.map(currency => (
                        <option key={currency} value={currency}>{currency}</option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                      <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </>
              )}
              <button type="submit" className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl shadow-lg transition-all">
                {authMode === 'login' ? 'Sign In' : 'Sign Up'}
              </button>
            </form>
          </>
        ) : (
          <form onSubmit={verifyAndLogin} className="space-y-4">
            <p className="text-slate-400 text-sm text-center mb-4">A 6-digit code has been sent to <span className="font-bold text-white">{authEmail}</span>.</p>
            <input type="text" maxLength={6} value={otp} onChange={e => setOtp(e.target.value)} className="w-full px-4 py-4 bg-slate-800 border border-slate-700 rounded-xl text-slate-100 text-center text-2xl tracking-[1em]" placeholder="000000" required aria-label="One-Time Password" />
            <button type="submit" className="w-full py-3 px-4 bg-green-600 hover:bg-green-500 text-white font-bold rounded-xl shadow-lg">Verify OTP</button>
            <button type="button" onClick={() => { setShowOtp(false); setAuthError(null); }} className="w-full py-2 text-slate-500 font-bold text-sm hover:text-white transition-colors">
              Go Back
            </button>
          </form>
        )}
      </div>
    </div>
  );

  if (activeView === 'owner') return <OwnerPanel user={user} onExit={() => setActiveView('sheet')} />;

  return (
    <div className="flex flex-col h-screen max-h-screen overflow-hidden bg-slate-950">
      <TopMenu 
        user={user} 
        onMenuClick={handleMenuClick} 
        onLogout={handleLogout} 
        selectedCurrency={selectedCurrency}
        onCurrencyChange={handleCurrencyChange}
      />
      
      <Toolbar 
        activeCell={sheetState.activeCell}
        cellData={sheetState.activeCell ? sheetState.data[`${sheetState.activeCell.col}-${sheetState.activeCell.row}`] : undefined}
        onFormatChange={handleFormatChange}
        onFormulaChange={(val) => {
          if (sheetState.activeCell) {
             if (val.startsWith('=') && user?.plan === 'free' && !BASIC_FORMULAS.includes(val.match(/^=(\w+)/)?.[1]?.toUpperCase() || '')) { 
               setShowUpgradeModal(true); 
               return; 
             } 
             handleCellChange(sheetState.activeCell.col, sheetState.activeCell.row, val);
          }
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
      />

      <div className="flex-1 overflow-hidden p-2 relative">
        <VirtualGrid 
          state={sheetState} 
          onCellChange={handleCellChange} 
          onCellFocus={(col, row) => {
            const { activeCell, data } = sheetState;
            // Handle Formula Reference Selection
            if (activeCell) {
                const key = `${activeCell.col}-${activeCell.row}`;
                const rawValue = data[key]?.value?.toString() || '';
                
                // Check if we are in formula edit mode (starts with =) and expecting a reference (ends with operator/separator)
                if (rawValue.startsWith('=') && ['=', '(', ',', '+', '-', '*', '/'].some(char => rawValue.trim().endsWith(char))) {
                    const ref = `${getColumnName(col)}${row + 1}`;
                    handleCellChange(activeCell.col, activeCell.row, rawValue + ref);
                    return; // Prevent focus change so editing continues
                }
            }
            // Default behavior: Change focus
            setSheetState(prev => ({ ...prev, activeCell: { col, row }, selection: {start: {col, row}, end: {col, row}} }))
          }}
          onSelectionChange={(start, end) => setSheetState(prev => ({ ...prev, selection: { start, end } }))}
          onFillRange={handleFillRange}
          onSetFillRange={(range) => setSheetState(prev => ({ ...prev, fillRange: range }))}
        />
        
        {user && PLAN_PERMISSIONS[user.plan].ai && (
          <button onClick={() => { setAiToolActive('analysis'); setAiPrompt(''); setAiResponse(null); }} className="absolute bottom-6 right-6 p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl shadow-2xl hover:scale-105 active:scale-95 transition-all z-50 flex items-center gap-2 font-bold">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
            </svg>
            AI Assistant
          </button>
        )}

        {aiToolActive !== null && (
          <div className="absolute inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
              <div className="px-6 py-4 bg-slate-800 flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">AI {aiToolActive === 'analysis' ? 'Analysis' : 'Formula'} Tool</h3>
                <button onClick={() => setAiToolActive(null)} className="p-2 text-slate-400 hover:text-white">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="p-6 space-y-4">
                <textarea 
                  className="w-full h-32 bg-slate-800 border border-slate-700 rounded-xl p-4 text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  placeholder={aiToolActive === 'analysis' ? "Ask anything about your data..." : "Describe the formula you need (e.g., 'sum of column A', 'average of B1 to B10')..."}
                  value={aiPrompt} 
                  onChange={(e) => setAiPrompt(e.target.value)} 
                />
                <button 
                  onClick={aiToolActive === 'analysis' ? handleAnalyzeData : handleGenerateFormula} 
                  disabled={isAiLoading || !aiPrompt} 
                  className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl flex items-center justify-center gap-2"
                >
                  {isAiLoading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : (aiToolActive === 'analysis' ? 'Analyze Data' : 'Generate Formula')}
                </button>
                {aiResponse && <div className="mt-4 p-4 bg-slate-800 rounded-xl border border-slate-700 text-slate-300 text-xs font-mono max-h-40 overflow-auto">{aiResponse}</div>}
              </div>
            </div>
          </div>
        )}

        {showUpgradeModal && (
          <div className="absolute inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="w-full max-w-sm bg-slate-900 border border-blue-500/50 rounded-3xl p-8 text-center shadow-2xl">
              <div className="w-20 h-20 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto mb-6 border border-blue-500/30">
                <svg className="w-10 h-10 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Access Locked</h2>
              <p className="text-slate-400 text-sm mb-8">Unlock professional tools and formulas with our pro plans.</p>
              <div className="space-y-3">
                <button onClick={() => handlePayment('student')} className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl border border-slate-700 flex justify-between px-4">
                  <span>Student</span><span>{PRICING.student[user?.currency || selectedCurrency || DEFAULT_CURRENCY].label}</span>
                </button>
                <button onClick={() => handlePayment('premium')} className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold rounded-xl flex justify-between px-4 shadow-lg shadow-blue-500/20">
                  <span>Premium</span><span>{PRICING.premium[user?.currency || selectedCurrency || DEFAULT_CURRENCY].label}</span>
                </button>
                <button onClick={() => setShowUpgradeModal(false)} className="w-full py-3 text-slate-500 font-bold text-sm">Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-1.5 bg-slate-900 border-t border-slate-800 text-white flex items-center justify-between text-[10px] font-bold uppercase tracking-widest overflow-hidden">
        <div className="flex items-center gap-4">
          <span className={`${user?.plan === 'free' ? 'text-slate-500' : 'text-blue-400'}`}>{user?.plan || 'Free'} Active</span>
          <div className="w-px h-3 bg-slate-800" />
          <span className="text-slate-500 hidden sm:inline">Synced: {lastSynced}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-400">{INITIAL_ROWS.toLocaleString()} Rows</span>
          <div className="flex items-center gap-1.5"><div className={`w-1.5 h-1.5 rounded-full animate-pulse ${isSaving ? 'bg-amber-500' : 'bg-green-500'}`} />{isSaving ? 'Syncing' : 'Connected'}</div>
        </div>
      </div>
    </div>
  );
};

const OwnerPanel: React.FC<{ user: User | null; onExit: () => void }> = ({ user, onExit }) => {
  if (user?.role !== 'owner') {
    console.warn("Unauthorized access attempt to OwnerPanel.");
    return null; 
  }

  const [pending, setPending] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const loadPending = async () => { 
    setLoading(true); 
    setPending(await db.getPendingStudents()); 
    setLoading(false); 
  };
  useEffect(() => { loadPending(); }, []);
  const handleAction = async (email: string, action: 'approve' | 'reject' | 'ban') => {
    if (action === 'approve') await db.updateVerification(email, 'approved');
    else if (action === 'reject') await db.updateVerification(email, 'rejected');
    else if (action === 'ban') await db.banUser(email, BAN_DURATION_MS);
    loadPending();
  };
  return (
    <div className="flex flex-col h-screen bg-slate-950">
      <div className="px-6 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center text-slate-900 font-black">GM</div>
          <h1 className="text-xl font-bold text-white tracking-tight">God-Mode Access</h1>
        </div>
        <button onClick={onExit} className="px-4 py-2 bg-slate-800 text-white font-bold rounded-xl text-sm">Back</button>
      </div>
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Pending Approvals</h2>
          {loading ? (
            <div className="text-slate-500">Loading...</div>
          ) : pending.length === 0 ? (
            <div className="py-20 text-center text-slate-600 bg-slate-900 rounded-3xl border border-dashed border-slate-800">Queue empty.</div>
          ) : (
            <div className="grid gap-4">
              {pending.map(p => (
                <div key={p.email} className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex flex-col md:flex-row items-center gap-6">
                  {p.studentIdUrl && <img src={p.studentIdUrl} alt="Student ID" className="w-32 h-32 object-cover rounded-xl border border-slate-800" />}
                  <div className="flex-1">
                    <p className="text-white font-bold text-lg">{p.email}</p>
                    <span className="text-xs text-slate-500">UID: {p.id.substring(0,8)}</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleAction(p.email, 'approve')} className="px-4 py-2 bg-green-600 text-white font-bold rounded-xl text-sm">Approve</button>
                    <button onClick={() => handleAction(p.email, 'ban')} className="px-4 py-2 bg-red-600 text-white font-bold rounded-xl text-sm">Ban</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;