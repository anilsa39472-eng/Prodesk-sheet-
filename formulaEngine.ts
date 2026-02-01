import { HyperFormula } from 'hyperformula';
import { SheetData, CellValue } from '../types';
import { INITIAL_COLS, INITIAL_ROWS } from '../constants';

class FormulaEngine {
  private hf: HyperFormula | null = null;
  private sheetId: number = 0;

  initialize() {
    if (this.hf) return;
    
    try {
      this.hf = HyperFormula.buildEmpty({
        licenseKey: 'gpl-v3',
        maxRows: INITIAL_ROWS,
        maxColumns: INITIAL_COLS,
        useArrayArithmetic: true,
        useColumnIndex: false, 
      });
      const sheetName = this.hf.addSheet('Sheet1');
      const id = this.hf.getSheetId(sheetName);
      this.sheetId = id !== undefined ? id : 0;
    } catch (e) {
      console.error("Failed to initialize HyperFormula engine", e);
    }
  }

  loadData(data: SheetData) {
    if (!this.hf) this.initialize();
    if (!this.hf) return;
    
    try {
      if (this.hf.doesSheetExist('Sheet1')) {
          this.hf.clearSheet(this.sheetId);
      }

      const changes: any[] = [];
      Object.entries(data).forEach(([key, cell]) => {
          if (cell.value !== null && cell.value !== undefined && cell.value !== '') {
              const [c, r] = key.split('-').map(Number);
              const val = cell.value;
              
              if (!isNaN(c) && !isNaN(r)) {
                const isNum = !isNaN(Number(val)) && String(val).trim() !== '';
                let finalVal: string | number = val;
                if (isNum && !String(val).startsWith('=')) {
                    finalVal = Number(val);
                }

                changes.push({ 
                    sheet: this.sheetId, 
                    col: c, 
                    row: r,
                    val: finalVal 
                });
              }
          }
      });

      if (changes.length > 0) {
        this.hf.batch(() => {
            changes.forEach(change => {
                 this.hf!.setCellContents(
                    { sheet: change.sheet, col: change.col, row: change.row },
                    change.val
                );
            });
        });
      }
    } catch (e) {
      console.error("Error loading data into formula engine", e);
    }
  }

  setCell(col: number, row: number, value: string): Record<string, CellValue> {
    if (!this.hf) this.initialize();
    if (!this.hf) return { [`${col}-${row}`]: value };

    try {
      const isNum = !isNaN(Number(value)) && value.trim() !== '';
      const finalVal = (isNum && !value.startsWith('=')) ? Number(value) : value;

      const changes = this.hf.setCellContents(
        { sheet: this.sheetId, col, row },
        finalVal
      );

      return this.processChanges(changes);
    } catch (e) {
      console.error("Formula evaluation error", e);
      return { [`${col}-${row}`]: "#ERROR" };
    }
  }

  setCells(updates: {col: number, row: number, value: string}[]): Record<string, CellValue> {
    if (!this.hf) this.initialize();
    if (!this.hf) return {};
    
    try {
      const allChanges: any[] = [];
      
      this.hf.batch(() => {
          updates.forEach(u => {
              const isNum = !isNaN(Number(u.value)) && u.value.trim() !== '';
              const finalVal = (isNum && !u.value.startsWith('=')) ? Number(u.value) : u.value;
              
              const changes = this.hf!.setCellContents(
                  { sheet: this.sheetId, col: u.col, row: u.row },
                  finalVal
              );
              allChanges.push(...changes);
          });
      });

      return this.processChanges(allChanges);
    } catch (e) {
      console.error("Batch update error", e);
      return {};
    }
  }

  // Fix: Use insertRows for adding rows
  addRows(index: number, amount: number, maxColumns: number): void {
    if (!this.hf) this.initialize();
    if (!this.hf) return;
    try {
      this.hf.insertRows(this.sheetId, index, amount);
    } catch (e) {
      console.error("Error adding rows to HyperFormula:", e);
    }
  }

  // Fix: Use deleteRows for removing rows
  removeRows(index: number, amount: number): void {
    if (!this.hf) this.initialize();
    if (!this.hf) return;
    try {
      this.hf.deleteRows(this.sheetId, index, amount);
    } catch (e) {
      console.error("Error removing rows from HyperFormula:", e);
    }
  }

  // Fix: Use insertColumns for adding columns
  addColumns(index: number, amount: number, maxRows: number): void {
    if (!this.hf) this.initialize();
    if (!this.hf) return;
    try {
      this.hf.insertColumns(this.sheetId, index, amount);
    } catch (e) {
      console.error("Error adding columns to HyperFormula:", e);
    }
  }

  // Fix: Use deleteColumns for removing columns
  removeColumns(index: number, amount: number): void {
    if (!this.hf) this.initialize();
    if (!this.hf) return;
    try {
      this.hf.deleteColumns(this.sheetId, index, amount);
    } catch (e) {
      console.error("Error removing columns from HyperFormula:", e);
    }
  }

  private processChanges(changes: any[]): Record<string, CellValue> {
    if (!this.hf) return {};
    const updates: Record<string, CellValue> = {};
    changes.forEach(change => {
       const { col, row, sheet } = change.address;
       if (sheet === this.sheetId) {
         const val = this.hf!.getCellValue({ sheet, col, row });
         let computed: CellValue = '';
         
         if (typeof val === 'object' && val !== null) {
            computed = (val as any).message || (val as any).type || '#ERROR';
         } else {
            computed = String(val);
         }
         updates[`${col}-${row}`] = computed;
       }
    });
    return updates;
  }
}

export const formulaEngine = new FormulaEngine();