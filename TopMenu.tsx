
import React, { useState, useRef, useEffect } from 'react';
import { MenuType, User, CurrencyCode } from '../types';
import { SUPPORTED_CURRENCIES } from '../constants'; // Import SUPPORTED_CURRENCIES

interface TopMenuProps {
  user: User | null;
  onMenuClick: (type: MenuType, subItem?: string) => void;
  onLogout: () => void;
  selectedCurrency: CurrencyCode; // Pass selected currency
  onCurrencyChange: (currency: CurrencyCode) => void; // Pass handler for currency change
}

const MENU_ITEMS: Record<string, string[]> = {
  [MenuType.EDIT]: ['Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Find and Replace'],
  [MenuType.INSERT]: ['Row Above', 'Row Below', 'Column Left', 'Column Right', 'Chart', 'Image'],
  [MenuType.LAYOUT]: ['Theme', 'Formatting', 'Freeze Panes', 'Gridlines'],
  [MenuType.DATA]: ['Sort Range', 'Filter Views', 'Data Validation', 'Pivot Table'],
  [MenuType.VIEW]: ['Zoom', 'Full Screen', 'Show Formulas'],
  [MenuType.FUNCTIONS]: ['SUM', 'AVERAGE', 'IF', 'COUNT', 'VLOOKUP', 'QUERY'],
  [MenuType.AI_TOOLS]: ['Data Summary', 'Trend Analysis', 'Auto Formula', 'Data Cleaner'],
  [MenuType.SETTINGS]: ['Account', 'Plan Details', 'Billing', 'Keyboard Shortcuts'],
  [MenuType.OWNER]: ['User Management', 'Verifications', 'Server Status', 'Global Logs']
};

const TopMenu: React.FC<TopMenuProps> = ({ user, onMenuClick, onLogout, selectedCurrency, onCurrencyChange }) => {
  const [activeSubMenu, setActiveSubMenu] = useState<MenuType | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setActiveSubMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menus: MenuType[] = [
    MenuType.EDIT, MenuType.INSERT, MenuType.LAYOUT, MenuType.DATA,
    MenuType.VIEW, MenuType.FUNCTIONS, MenuType.AI_TOOLS, MenuType.SETTINGS
  ];

  if (user?.role === 'owner') {
    menus.push(MenuType.OWNER);
  }

  return (
    <div className="flex flex-col items-stretch bg-slate-900 border-b border-slate-800 z-[100] shadow-xl overflow-visible">
      <div className="flex items-center justify-between px-4 py-2 gap-4 overflow-visible">
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center font-black text-white shadow-lg text-sm">P</div>
          <span className="font-bold text-slate-100 hidden sm:inline tracking-tight">ProDesk Sheet</span>
        </div>
        
        <div className="flex-1 flex flex-wrap items-center gap-1 overflow-visible">
          {menus.map(menu => (
            <div key={menu} className="relative overflow-visible">
              <button
                onClick={() => {
                  setActiveSubMenu(activeSubMenu === menu ? null : menu);
                  // onMenuClick(menu); // Only call specific actions via sub-items
                }}
                className={`
                  px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap
                  ${activeSubMenu === menu ? 'bg-slate-800 text-white shadow-inner' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'}
                  ${menu === MenuType.OWNER ? 'text-amber-500 hover:bg-amber-500/10' : ''}
                `}
              >
                {menu}
              </button>
              
              {activeSubMenu === menu && (
                <div 
                  ref={dropdownRef}
                  className="absolute top-full left-0 mt-1 w-48 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl py-2 z-[110] animate-slide-up"
                >
                  {MENU_ITEMS[menu] && MENU_ITEMS[menu].map(item => (
                    <button 
                      key={item}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-slate-300 hover:bg-blue-600 hover:text-white transition-colors"
                      onClick={() => {
                        onMenuClick(menu, item); // Pass both menu type and sub-item
                        setActiveSubMenu(null);
                      }}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {user && ( // Only show currency selector if user is logged in
            <div className="relative">
              <select
                value={selectedCurrency}
                onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
                className="px-2 py-1 bg-slate-800 border border-slate-700 rounded-lg text-[10px] font-bold uppercase text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 appearance-none pr-6 cursor-pointer"
                aria-label="Select Currency"
              >
                {SUPPORTED_CURRENCIES.map(currency => (
                  <option key={currency} value={currency}>{currency}</option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center px-1 pointer-events-none">
                <svg className="w-3 h-3 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
              </div>
            </div>
          )}
          <div className="hidden md:flex flex-col items-end">
            <span className="text-[10px] font-bold text-slate-200 uppercase tracking-widest leading-none">
              {user?.email ? user.email.split('@')[0] : 'User'}
            </span>
            <span className={`text-[9px] font-bold uppercase ${user?.plan === 'free' ? 'text-slate-500' : 'text-blue-400'}`}>
              {user?.plan || 'Free'}
            </span>
          </div>
          <button onClick={onLogout} className="p-2 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-all border border-slate-700/50">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default TopMenu;