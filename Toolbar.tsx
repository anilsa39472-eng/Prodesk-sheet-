
import React from 'react';
import { 
  Bold, Italic, AlignLeft, AlignCenter, AlignRight, 
  Type, PaintBucket, FunctionSquare, Undo2, Redo2,
  ChevronDown
} from 'lucide-react';
import { CellData } from '../types';

interface ToolbarProps {
  activeCell: { col: number; row: number } | null;
  cellData: CellData | undefined;
  onFormatChange: (key: keyof NonNullable<CellData['format']>, value: any) => void;
  onFormulaChange: (value: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export const Toolbar: React.FC<ToolbarProps> = ({ 
  activeCell, 
  cellData, 
  onFormatChange, 
  onFormulaChange,
  onUndo,
  onRedo,
  canUndo,
  canRedo
}) => {
  const format = cellData?.format || {};
  const displayValue = cellData ? (cellData.value?.toString() || '') : '';
  const cellRef = activeCell ? `${String.fromCharCode(65 + activeCell.col)}${activeCell.row + 1}` : '';

  const IconButton = ({ 
    isActive, 
    onClick, 
    children,
    title,
    disabled
  }: { 
    isActive?: boolean; 
    onClick: () => void; 
    children: React.ReactNode;
    title?: string;
    disabled?: boolean;
  }) => (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`
        p-2 rounded-lg transition-all duration-200 flex items-center justify-center relative group
        ${disabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}
        ${isActive 
          ? 'bg-blue-500/20 text-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.2)]' 
          : !disabled && 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
        }
      `}
    >
      {children}
    </button>
  );

  const Divider = () => <div className="w-px h-6 bg-slate-800 mx-1" />;

  return (
    <div className="flex flex-col gap-3 px-4 py-3 bg-slate-900/95 backdrop-blur-sm border-b border-slate-800 z-50 shadow-sm relative">
      {/* Tools Row */}
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
        
        {/* History Group */}
        <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800/60 shadow-inner">
          <IconButton onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
            <Undo2 size={16} />
          </IconButton>
          <IconButton onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)">
            <Redo2 size={16} />
          </IconButton>
        </div>

        {/* Text Styling Group */}
        <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800/60 shadow-inner">
          <div className="flex items-center px-2 cursor-pointer hover:bg-slate-900 rounded-lg group">
             <span className="text-xs font-semibold text-slate-300 mr-1">Inter</span>
             <ChevronDown size={12} className="text-slate-500" />
          </div>
          <Divider />
          <IconButton 
            isActive={format.bold} 
            onClick={() => onFormatChange('bold', !format.bold)}
            title="Bold (Ctrl+B)"
          >
            <Bold size={16} strokeWidth={2.5} />
          </IconButton>
          <IconButton 
            isActive={format.italic} 
            onClick={() => onFormatChange('italic', !format.italic)}
            title="Italic (Ctrl+I)"
          >
            <Italic size={16} />
          </IconButton>
        </div>

        {/* Colors Group */}
        <div className="flex items-center gap-1 p-1 px-3 bg-slate-950 rounded-xl border border-slate-800/60 shadow-inner">
          <div className="relative group flex items-center justify-center p-1 rounded hover:bg-slate-900 cursor-pointer">
            <Type size={16} className="text-slate-300" />
            <div className="absolute bottom-1 w-4 h-0.5 rounded-full" style={{ backgroundColor: format.color || '#e2e8f0' }} />
            <input 
              type="color" 
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              onChange={(e) => onFormatChange('color', e.target.value)}
              value={format.color || '#e2e8f0'}
            />
          </div>
          <div className="w-px h-6 bg-slate-800 mx-2" />
          <div className="relative group flex items-center justify-center p-1 rounded hover:bg-slate-900 cursor-pointer">
            <PaintBucket size={16} className="text-slate-300" />
            <div className="absolute bottom-1 w-4 h-0.5 rounded-full" style={{ backgroundColor: format.bg || 'transparent' }} />
            <input 
              type="color" 
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              onChange={(e) => onFormatChange('bg', e.target.value)}
              value={format.bg || '#ffffff'}
            />
          </div>
        </div>

        {/* Alignment Group */}
        <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800/60 shadow-inner">
          <IconButton 
            isActive={format.align === 'left' || !format.align} 
            onClick={() => onFormatChange('align', 'left')}
          >
            <AlignLeft size={16} />
          </IconButton>
          <IconButton 
            isActive={format.align === 'center'} 
            onClick={() => onFormatChange('align', 'center')}
          >
            <AlignCenter size={16} />
          </IconButton>
          <IconButton 
            isActive={format.align === 'right'} 
            onClick={() => onFormatChange('align', 'right')}
          >
            <AlignRight size={16} />
          </IconButton>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-950 rounded-xl border border-slate-800/80 min-w-[80px] justify-center shadow-inner">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Fx</span>
          <span className="text-xs font-mono font-bold text-blue-400">{cellRef || '--'}</span>
        </div>
        
        <div className="flex-1 flex items-center gap-3 bg-slate-950 rounded-xl border border-slate-800/80 px-4 py-2 shadow-inner focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500/50 transition-all">
          <FunctionSquare size={16} className="text-slate-500 flex-shrink-0" />
          <div className="w-px h-4 bg-slate-700" />
          <input 
            className="w-full bg-transparent border-none outline-none text-sm font-mono text-slate-200 placeholder-slate-600"
            placeholder="f(x) value or formula"
            value={displayValue}
            onChange={(e) => onFormulaChange(e.target.value)}
            disabled={!activeCell}
          />
        </div>
      </div>
    </div>
  );
};
