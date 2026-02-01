
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { SheetData, SheetState } from '../types';
import { INITIAL_ROWS, INITIAL_COLS, DEFAULT_COL_WIDTH, DEFAULT_ROW_HEIGHT, getColumnName } from '../constants';

interface VirtualGridProps {
  state: SheetState;
  onCellChange: (col: number, row: number, value: string) => void;
  onCellFocus: (col: number, row: number) => void;
  onSelectionChange: (start: {col: number, row: number}, end: {col: number, row: number}) => void;
  onFillRange: (start: {col: number, row: number}, end: {col: number, row: number}) => void;
  onSetFillRange: (range: {start: {col: number, row: number}, end: {col: number, row: number}} | null) => void;
}

export const VirtualGrid: React.FC<VirtualGridProps> = ({ state, onCellChange, onCellFocus, onSelectionChange, onFillRange, onSetFillRange }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [isFilling, setIsFilling] = useState(false);
  const [isSelecting, setIsSelecting] = useState(false);
  const startSelectionCell = useRef<{col: number, row: number} | null>(null);

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setViewportSize({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight
        });
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
    setScrollLeft(e.currentTarget.scrollLeft);
  };

  const getCellCoordsFromEvent = useCallback((clientX: number, clientY: number) => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left + scrollLeft - 40; // 40 is the row headers width
    const y = clientY - rect.top + scrollTop - 32; // 32 is the col headers height

    const colIdx = Math.max(0, Math.min(INITIAL_COLS - 1, Math.floor(x / DEFAULT_COL_WIDTH)));
    const rowIdx = Math.max(0, Math.min(INITIAL_ROWS - 1, Math.floor(y / DEFAULT_ROW_HEIGHT)));
    return { col: colIdx, row: rowIdx };
  }, [scrollLeft, scrollTop]);

  const visibleRows = useMemo(() => {
    const startRow = Math.max(0, Math.floor(scrollTop / DEFAULT_ROW_HEIGHT));
    const count = Math.ceil(viewportSize.height / DEFAULT_ROW_HEIGHT) + 5;
    return Array.from({ length: Math.min(count, INITIAL_ROWS - startRow) }, (_, i) => startRow + i);
  }, [scrollTop, viewportSize.height]);

  const visibleCols = useMemo(() => {
    const startCol = Math.max(0, Math.floor(scrollLeft / DEFAULT_COL_WIDTH));
    const count = Math.ceil(viewportSize.width / DEFAULT_COL_WIDTH) + 2;
    return Array.from({ length: Math.min(count, INITIAL_COLS - startCol) }, (_, i) => startCol + i);
  }, [scrollLeft, viewportSize.width]);

  const totalWidth = INITIAL_COLS * DEFAULT_COL_WIDTH;
  const totalHeight = INITIAL_ROWS * DEFAULT_ROW_HEIGHT;

  const updateFillSelection = (clientX: number, clientY: number) => {
    if (state.activeCell && containerRef.current) {
      const cell = getCellCoordsFromEvent(clientX, clientY);
      if (!cell) return;
      
      const dx = Math.abs(cell.col - state.activeCell.col);
      const dy = Math.abs(cell.row - state.activeCell.row);

      let targetCol = state.activeCell.col;
      let targetRow = state.activeCell.row;

      if (dx > dy) { // Dragging horizontally
        targetCol = cell.col;
        targetRow = state.activeCell.row;
      } else { // Dragging vertically
        targetCol = state.activeCell.col;
        targetRow = cell.row;
      }
      onSetFillRange({ start: state.activeCell, end: { col: targetCol, row: targetRow } });
    }
  };

  const handleFillHandleMouseDown = (e: React.MouseEvent) => {
    if (!state.activeCell) return;
    e.stopPropagation();
    setIsFilling(true);
    onSetFillRange({ start: state.activeCell, end: state.activeCell });
  };

  const handleFillHandleTouchStart = (e: React.TouchEvent) => {
    if (!state.activeCell) return;
    e.stopPropagation();
    setIsFilling(true);
    onSetFillRange({ start: state.activeCell, end: state.activeCell });
  };

  const handleGridMouseDown = (e: React.MouseEvent) => {
    const cell = getCellCoordsFromEvent(e.clientX, e.clientY);
    if (!cell) return;
    
    startSelectionCell.current = cell;
    setIsSelecting(true);
    onCellFocus(cell.col, cell.row); // Also set active cell
    onSelectionChange(cell, cell);
  };

  const handleGridTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    const cell = getCellCoordsFromEvent(touch.clientX, touch.clientY);
    if (!cell) return;
    
    startSelectionCell.current = cell;
    setIsSelecting(true);
    onCellFocus(cell.col, cell.row);
    onSelectionChange(cell, cell);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isFilling) {
      updateFillSelection(e.clientX, e.clientY);
    } else if (isSelecting && startSelectionCell.current) {
      const currentCell = getCellCoordsFromEvent(e.clientX, e.clientY);
      if (currentCell) {
        onSelectionChange(startSelectionCell.current, currentCell);
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.cancelable) e.preventDefault(); 
    const touch = e.touches[0];
    if (isFilling) {
      updateFillSelection(touch.clientX, touch.clientY);
    } else if (isSelecting && startSelectionCell.current) {
      const currentCell = getCellCoordsFromEvent(touch.clientX, touch.clientY);
      if (currentCell) {
        onSelectionChange(startSelectionCell.current, currentCell);
      }
    }
  };

  const handleMouseUp = () => {
    if (isFilling && state.fillRange) {
      onFillRange(state.fillRange.start, state.fillRange.end);
      setIsFilling(false);
      onSetFillRange(null);
    }
    if (isSelecting) {
      setIsSelecting(false);
      startSelectionCell.current = null;
    }
  };

  const handleTouchEnd = () => {
    handleMouseUp();
  };

  const fillPreviewStyle = useMemo(() => {
    if (!state.fillRange) return null;
    const minCol = Math.min(state.fillRange.start.col, state.fillRange.end.col);
    const maxCol = Math.max(state.fillRange.start.col, state.fillRange.end.col);
    const minRow = Math.min(state.fillRange.start.row, state.fillRange.end.row);
    const maxRow = Math.max(state.fillRange.start.row, state.fillRange.end.row);

    return {
      left: minCol * DEFAULT_COL_WIDTH,
      top: minRow * DEFAULT_ROW_HEIGHT,
      width: (maxCol - minCol + 1) * DEFAULT_COL_WIDTH,
      height: (maxRow - minRow + 1) * DEFAULT_ROW_HEIGHT,
      border: '2px dashed #3B82F6',
      pointerEvents: 'none' as const,
      zIndex: 40,
      position: 'absolute' as const
    };
  }, [state.fillRange]);

  const selectionStyle = useMemo(() => {
    if (!state.selection || !state.activeCell) return null; // Only show selection if active cell exists
    const minCol = Math.min(state.selection.start.col, state.selection.end.col);
    const maxCol = Math.max(state.selection.start.col, state.selection.end.col);
    const minRow = Math.min(state.selection.start.row, state.selection.end.row);
    const maxRow = Math.max(state.selection.start.row, state.selection.end.row);

    // If selection is just the active cell, don't show a separate selection highlight
    if (minCol === maxCol && minRow === maxRow && minCol === state.activeCell.col && minRow === state.activeCell.row) {
        return null;
    }

    return {
      left: minCol * DEFAULT_COL_WIDTH,
      top: minRow * DEFAULT_ROW_HEIGHT,
      width: (maxCol - minCol + 1) * DEFAULT_COL_WIDTH,
      height: (maxRow - minRow + 1) * DEFAULT_ROW_HEIGHT,
      backgroundColor: 'rgba(59, 130, 246, 0.1)', // Blue-500 with opacity
      border: '1px solid #3B82F6', // Blue-500 border
      pointerEvents: 'none' as const,
      zIndex: 35,
      position: 'absolute' as const
    };
  }, [state.selection, state.activeCell]);

  return (
    <div 
      ref={containerRef}
      onScroll={handleScroll}
      onMouseDown={handleGridMouseDown}
      onTouchStart={handleGridTouchStart}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative w-full h-full overflow-auto bg-slate-900 border border-slate-700/50 rounded-lg shadow-2xl"
    >
      <div style={{ width: totalWidth, height: totalHeight, position: 'absolute', top: 0, left: 0 }} />

      <div 
        className="sticky top-0 z-20 flex bg-slate-800 border-b border-slate-700 shadow-sm"
        style={{ transform: `translateX(${-scrollLeft}px)`, width: totalWidth }}
      >
        <div className="flex-shrink-0 w-10 h-8 bg-gradient-to-b from-slate-800 to-slate-900 border-r border-slate-700 flex items-center justify-center text-[10px] text-slate-500 font-bold sticky left-0 z-30">
          #
        </div>
        {Array.from({ length: INITIAL_COLS }).map((_, i) => (
          <div 
            key={i}
            className="flex-shrink-0 h-8 border-r border-slate-700/80 bg-gradient-to-b from-slate-800 to-slate-900 flex items-center justify-center text-xs text-slate-400 font-medium"
            style={{ width: DEFAULT_COL_WIDTH }}
          >
            {getColumnName(i)}
          </div>
        ))}
      </div>

      <div 
        className="absolute left-0 z-10 bg-slate-800 border-r border-slate-700 shadow-sm"
        style={{ transform: `translateY(${-scrollTop}px)`, top: 32, height: totalHeight }}
      >
        {visibleRows.map(rowIdx => (
          <div 
            key={rowIdx}
            className="w-10 flex items-center justify-center text-[10px] text-slate-500 border-b border-slate-700/50 bg-gradient-to-r from-slate-800 to-slate-900"
            style={{ height: DEFAULT_ROW_HEIGHT, position: 'absolute', top: rowIdx * DEFAULT_ROW_HEIGHT }}
          >
            {rowIdx + 1}
          </div>
        ))}
      </div>

      <div className="absolute top-8 left-10">
        {selectionStyle && <div style={selectionStyle!} />}
        {state.fillRange && <div style={fillPreviewStyle!} />}
        
        {visibleRows.map(rowIdx => (
          <div 
            key={rowIdx} 
            className="flex"
            style={{ position: 'absolute', top: rowIdx * DEFAULT_ROW_HEIGHT, left: 0 }}
          >
            {visibleCols.map(colIdx => {
              const cellKey = `${colIdx}-${rowIdx}`;
              const cellData = state.data[cellKey];
              const isActive = state.activeCell?.col === colIdx && state.activeCell?.row === rowIdx;
              const displayValue = cellData?.computedValue !== undefined ? cellData.computedValue : cellData?.value;
              const format = cellData?.format || {};
              
              const cellStyle: React.CSSProperties = {
                 width: DEFAULT_COL_WIDTH, 
                 height: DEFAULT_ROW_HEIGHT,
                 position: 'absolute',
                 left: colIdx * DEFAULT_COL_WIDTH,
                 fontWeight: format.bold ? 'bold' : 'normal',
                 fontStyle: format.italic ? 'italic' : 'normal',
                 color: format.color,
                 backgroundColor: format.bg,
                 textAlign: format.align || 'left',
              };

              return (
                <div 
                  key={cellKey}
                  // onClick={() => onCellFocus(colIdx, rowIdx)} // Managed by handleGridMouseDown
                  className={`
                    flex-shrink-0 border-r border-b border-slate-800/50 text-sm px-2 flex items-center overflow-hidden whitespace-nowrap
                    transition-colors cursor-text hover:bg-slate-800/30
                    ${isActive ? 'bg-blue-600/10 border-blue-500 ring-2 ring-blue-500 z-10 shadow-[0_0_15px_rgba(59,130,246,0.4)] rounded-sm' : ''}
                  `}
                  style={cellStyle}
                >
                  {isActive ? (
                    <div className="relative w-full h-full flex items-center">
                      <input
                        autoFocus
                        className="w-full h-full bg-transparent outline-none text-blue-100 font-medium"
                        style={{ textAlign: format.align || 'left' }}
                        value={cellData?.value?.toString() || ''}
                        onChange={(e) => onCellChange(colIdx, rowIdx, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = e.currentTarget.value;
                            onCellChange(colIdx, rowIdx, val);
                            e.preventDefault();
                            if (rowIdx + 1 < INITIAL_ROWS) {
                              onCellFocus(colIdx, rowIdx + 1);
                            }
                          } else if (e.key === 'Tab') {
                            const val = e.currentTarget.value;
                            onCellChange(colIdx, rowIdx, val);
                            e.preventDefault();
                            if (e.shiftKey) {
                              if (colIdx > 0) onCellFocus(colIdx - 1, rowIdx);
                            } else {
                              if (colIdx + 1 < INITIAL_COLS) onCellFocus(colIdx + 1, rowIdx);
                            }
                          } else if (e.key === 'ArrowDown') {
                            if (rowIdx + 1 < INITIAL_ROWS) onCellFocus(colIdx, rowIdx + 1);
                          } else if (e.key === 'ArrowUp') {
                            if (rowIdx > 0) onCellFocus(colIdx, rowIdx - 1);
                          } else if (e.key === 'ArrowRight' && (e.currentTarget.selectionStart === e.currentTarget.value.length || e.currentTarget.value === "")) {
                            if (colIdx + 1 < INITIAL_COLS) onCellFocus(colIdx + 1, rowIdx);
                          } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
                            if (colIdx > 0) onCellFocus(colIdx - 1, rowIdx);
                          }
                        }}
                      />
                      <div 
                        onMouseDown={handleFillHandleMouseDown}
                        onTouchStart={handleFillHandleTouchStart}
                        className="absolute bottom-0 right-0 w-3 h-3 bg-blue-500 border border-white cursor-crosshair z-30 translate-x-1/2 translate-y-1/2 hover:scale-125 transition-transform touch-none shadow-lg rounded-sm"
                      />
                    </div>
                  ) : (
                    <span className={`truncate ${displayValue?.toString().startsWith('=') ? 'text-slate-500' : 'text-slate-300'}`} style={{ width: '100%' }}>
                      {displayValue}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
