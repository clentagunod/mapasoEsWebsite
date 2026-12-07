import type { Cell, CellValue, Workbook, Worksheet } from 'exceljs';
import {
  PROPERTY_CONDITIONS, PROPERTY_SOURCES, blankPropertyDraft,
  type PropertyCondition, type PropertyDraft, type PropertyItem, type PropertySettings, type PropertySource,
} from '../features/property/types';

/*
 * Reads and writes the RPCSP register in the ENTRY_DATA layout of
 * properties.xlsx (header on rows 9-10, items from row 11, columns A to AL).
 * exceljs is large, so it is loaded only when someone imports or exports.
 * Cell contents are treated as plain text: trimmed, length-capped, never HTML.
 */

async function excel() {
  const mod = await import('exceljs');
  // The browser build is CommonJS, so bundlers may put the API under `default`.
  return (mod as unknown as { default?: typeof mod }).default ?? mod;
}

/** 1-based columns of ENTRY_DATA. */
const COL = {
  no: 1, acquiredOn: 2, icsNo: 3, propertyNo: 4, serialNo: 5, article: 6, propertyType: 7, description: 8, usefulLife: 9,
  source: 10, condition: 11,
  srcCentral: 12, srcDivision: 13, srcNlc: 14, srcLgu: 15, srcMooe: 16, srcOthers: 17,
  condFunctional: 18, condRepair: 19, condUnserviceable: 20,
  issuedOn: 21, quantity: 22, holder: 23, position: 24,
  returnedOn: 25, returnedQty: 26, returnedHolder: 27, returnReason: 28,
  reissuedOn: 29, reissuedQty: 30, reissuedHolder: 31,
  disposedQty: 32, balance: 33, unitCost: 34, remarks: 35, ris: 36, ics: 37, par: 38,
} as const;
const LAST_COL = COL.par;

/* ---------------------------------------------------------------- values */

/** Single-line text within the length firestore.rules accepts. */
const clean = (value: string, max: number) =>
  value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** The plain value of a cell: formulas give their cached result, rich text its text. */
function plain(value: CellValue): string | number | Date | null {
  if (value == null) return null;
  if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) return value;
  if (typeof value === 'boolean') return value ? 'TRUE' : '';
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  if ('result' in value) return plain((value.result ?? null) as CellValue);
  if ('text' in value && typeof value.text === 'string') return value.text;
  return null; // errors and formulas without a cached result
}

const asText = (value: string | number | Date | null, max: number) =>
  value == null ? '' : clean(value instanceof Date ? isoDay(value) : String(value), max);

function asNumber(value: string | number | Date | null): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[,₱\s]/g, ''));
    return value.trim() && Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const pad = (value: number) => String(value).padStart(2, '0');
const isoDay = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

function validDay(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1950 && year <= 2150 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? isoDay(date) : '';
}

/**
 * The register mixes typed dates ("08/31/2018"), Excel date serials (45807)
 * and placeholders ("-", "AVAILABLE"). Returns an ISO day, or '' when there is no date.
 * `ok` is false when the cell held something that looked like a date but wasn't valid.
 */
export function parseRegisterDate(value: string | number | Date | null): { day: string; ok: boolean } {
  if (value == null) return { day: '', ok: true };
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? { day: '', ok: false } : { day: isoDay(value), ok: true };
  if (typeof value === 'number') {
    // Serial 25569 is 1970-01-01. 18264..91311 covers 1950..2149.
    if (value < 18264 || value > 91311) return { day: '', ok: false };
    return { day: isoDay(new Date(Math.round((value - 25569) * 86400000))), ok: true };
  }
  const textValue = value.trim();
  if (!textValue || !/\d/.test(textValue)) return { day: '', ok: true }; // "-", "AVAILABLE", "N/A"
  let match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(textValue);
  if (match) { const day = validDay(Number(match[3]), Number(match[1]), Number(match[2])); return { day, ok: Boolean(day) }; }
  match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(textValue);
  if (match) { const day = validDay(Number(match[1]), Number(match[2]), Number(match[3])); return { day, ok: Boolean(day) }; }
  if (/^\d+(\.\d+)?$/.test(textValue)) return parseRegisterDate(Number(textValue));
  return { day: '', ok: false };
}

const sameWord = (a: string, b: string) => a.toLowerCase().replace(/\s+/g, ' ').trim() === b.toLowerCase();

function toSource(textValue: string, marks: Partial<Record<keyof typeof COL, boolean>>): PropertySource | '' {
  const found = PROPERTY_SOURCES.find((source) => sameWord(textValue, source));
  if (found) return found;
  if (textValue) return 'Others';
  // No typed source: read the X columns under "Transferred/Donated by".
  if (marks.srcCentral) return 'Central Office';
  if (marks.srcDivision) return 'Division Office';
  if (marks.srcNlc) return 'NLC';
  if (marks.srcLgu) return 'LGU';
  if (marks.srcMooe) return 'MOOE';
  if (marks.srcOthers) return 'Others';
  return '';
}

function toCondition(textValue: string, marks: Partial<Record<keyof typeof COL, boolean>>): PropertyCondition {
  if (sameWord(textValue, 'functional') || sameWord(textValue, 'functional/operational')) return 'Serviceable';
  const found = PROPERTY_CONDITIONS.find((condition) => sameWord(textValue, condition));
  if (found) return found;
  if (marks.condUnserviceable) return 'Unserviceable';
  if (marks.condRepair) return 'Needs Repair';
  return 'Serviceable';
}

/* ---------------------------------------------------------------- import */

export interface ImportRow {
  /** Row number in the sheet, for messages. */
  row: number;
  /** null when the row can't be imported; see `problems`. */
  draft: PropertyDraft | null;
  problems: string[];
  warnings: string[];
}

export interface ImportResult { sheetName: string; rows: ImportRow[] }

/** Finds the header row by its "Article" cell. Returns the row and how far the layout is shifted right. */
function findHeader(sheet: Worksheet): { row: number; offset: number } | null {
  const lastRow = Math.min(sheet.rowCount, 40);
  for (let row = 1; row <= lastRow; row += 1) {
    const cells = sheet.getRow(row);
    for (let col = 1; col <= Math.min(cells.cellCount, 60); col += 1) {
      if (!sameWord(asText(plain(cells.getCell(col).value), 40), 'article')) continue;
      const offset = col - COL.article;
      const description = asText(plain(sheet.getRow(row).getCell(COL.description + offset).value), 60);
      if (offset >= 0 && /description/i.test(description)) return { row, offset };
    }
  }
  return null;
}

function pickSheet(workbook: Workbook): { sheet: Worksheet; header: { row: number; offset: number } } | null {
  const named = workbook.worksheets.find((sheet) => sameWord(sheet.name, 'entry_data'));
  const candidates = named ? [named, ...workbook.worksheets.filter((sheet) => sheet !== named)] : workbook.worksheets;
  for (const sheet of candidates) {
    const header = findHeader(sheet);
    if (header) return { sheet, header };
  }
  return null;
}

/** Reads every item row. Rows with neither a property number nor an article (signatures, blank lines) are skipped. */
export async function readPropertyWorkbook(data: ArrayBuffer): Promise<ImportResult> {
  const lib = await excel();
  const workbook = new lib.Workbook();
  try {
    await workbook.xlsx.load(data);
  } catch {
    throw new Error('This file could not be read. Choose an Excel workbook (.xlsx).');
  }
  const found = pickSheet(workbook);
  if (!found) throw new Error('No sheet in this file has the register header ("Article" and "Item Description"). Use the ENTRY_DATA layout of properties.xlsx.');
  const { sheet, header } = found;
  const rows: ImportRow[] = [];

  for (let rowNo = header.row + 2; rowNo <= sheet.rowCount; rowNo += 1) {
    const sheetRow = sheet.getRow(rowNo);
    const cellAt = (key: keyof typeof COL): Cell => sheetRow.getCell(COL[key] + header.offset);
    const value = (key: keyof typeof COL) => plain(cellAt(key).value);
    // A merged cell spanning several items (one price for a computer set) counts only on its first row.
    const ownValue = (key: keyof typeof COL) => {
      const cell = cellAt(key);
      return cell.isMerged && cell.master.address !== cell.address ? null : plain(cell.value);
    };
    const str = (key: keyof typeof COL, max: number) => asText(value(key), max);
    const marked = (key: keyof typeof COL) => Boolean(str(key, 5));

    const propertyNo = str('propertyNo', 60) || str('icsNo', 60);
    const article = str('article', 120);
    const description = str('description', 300);
    if (!propertyNo && !article && !description) continue;
    if (!article && !description) continue; // signature lines under the table
    const problems: string[] = [];
    const warnings: string[] = [];
    if (!propertyNo) problems.push('No property number');
    if (!article) problems.push('No article');

    const date = (key: keyof typeof COL, label: string) => {
      const parsed = parseRegisterDate(value(key));
      if (!parsed.ok) warnings.push(`${label} "${str(key, 30)}" is not a date and was left blank`);
      return parsed.day;
    };
    const quantityValue = asNumber(value('quantity'));
    const quantity = quantityValue && quantityValue >= 1 ? Math.min(Math.round(quantityValue), 100000) : 1;
    if (str('quantity', 10) && !(quantityValue && quantityValue >= 1)) warnings.push('Quantity was not a number; 1 was used');
    const unitCost = Math.max(0, Math.min(asNumber(ownValue('unitCost')) ?? 0, 1000000000));

    const marks: Partial<Record<keyof typeof COL, boolean>> = {};
    for (const key of ['srcCentral', 'srcDivision', 'srcNlc', 'srcLgu', 'srcMooe', 'srcOthers', 'condFunctional', 'condRepair', 'condUnserviceable'] as const) {
      marks[key] = marked(key);
    }
    const sourceText = str('source', 60);
    const source = toSource(sourceText, marks);
    if (sourceText && !PROPERTY_SOURCES.some((item) => sameWord(sourceText, item))) warnings.push(`Source "${sourceText}" saved as Others`);

    const draft: PropertyDraft = {
      ...blankPropertyDraft(),
      propertyNo, icsNo: str('icsNo', 60), serialNo: str('serialNo', 80), acquiredOn: date('acquiredOn', 'Date'),
      article, propertyType: str('propertyType', 120), description, usefulLife: str('usefulLife', 40),
      source, condition: toCondition(str('condition', 40), marks),
      quantity, unitCost, remarks: str('remarks', 500),
      documents: { ris: str('ris', 60), ics: str('ics', 60), par: str('par', 60) },
    };

    // Accountable person. "AVAILABLE" means the item is in the custodian's stock.
    const holderName = str('holder', 120);
    const position = str('position', 120);
    const issuedOn = date('issuedOn', 'Date issued');
    const returnedHolder = str('returnedHolder', 120);
    const returnedOn = date('returnedOn', 'Date returned');
    const returnedQty = asNumber(value('returnedQty')) ?? 0;
    const reissuedHolder = str('reissuedHolder', 120);
    const reissuedOn = date('reissuedOn', 'Date re-issued');
    const disposedQty = Math.max(0, asNumber(value('disposedQty')) ?? 0);

    if (holderName && !sameWord(holderName, 'available')) draft.holder = { name: holderName, position };
    draft.issuedOn = issuedOn;
    if (returnedOn || returnedQty || returnedHolder) {
      draft.returned = {
        date: returnedOn, quantity: Math.max(0, Math.min(returnedQty, 100000)),
        holder: returnedHolder || draft.holder.name, reason: str('returnReason', 300),
      };
    }
    if (reissuedHolder) {
      draft.reissued = { date: reissuedOn, quantity: Math.max(0, asNumber(value('reissuedQty')) ?? quantity), holder: reissuedHolder };
      draft.holder = { name: reissuedHolder, position: sameWord(reissuedHolder, holderName) ? position : '' };
      draft.issuedOn = reissuedOn || issuedOn;
    }

    if (disposedQty >= quantity) {
      draft.status = 'disposed';
      draft.disposedQuantity = Math.min(disposedQty, 100000);
      draft.condition = 'Unserviceable';
      draft.holder = { name: '', position: '' };
    } else if (draft.returned.holder && !reissuedHolder) {
      draft.status = 'returned';
      draft.holder = { name: '', position: '' };
      draft.disposedQuantity = disposedQty;
    } else {
      draft.status = draft.holder.name ? 'issued' : 'available';
      draft.disposedQuantity = disposedQty;
    }

    rows.push({ row: rowNo, draft: problems.length ? null : draft, problems, warnings });
  }
  return { sheetName: sheet.name, rows };
}

/* ---------------------------------------------------------------- export */

const SOURCE_COLUMN: Record<PropertySource, keyof typeof COL> = {
  'Central Office': 'srcCentral', 'Regional Office': 'srcCentral', 'Division Office': 'srcDivision',
  'District Office': 'srcDivision', NLC: 'srcNlc', PLGU: 'srcLgu', LGU: 'srcLgu', BLGU: 'srcLgu', MOOE: 'srcMooe',
  PTA: 'srcOthers', 'Classroom Project': 'srcOthers', Others: 'srcOthers',
};
const CONDITION_COLUMN: Record<PropertyCondition, keyof typeof COL> = {
  Serviceable: 'condFunctional', 'Needs Repair': 'condRepair', Unserviceable: 'condUnserviceable',
};

function excelDate(day: string): Date | string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : '';
}

/** Writes the items as an ENTRY_DATA register and downloads it. `scope` describes the filters used. */
export async function exportPropertyRegister(items: PropertyItem[], settings: PropertySettings, scope: string, fileName: string) {
  const buffer = await buildPropertyRegister(items, settings, scope);
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The register workbook as .xlsx bytes. */
export async function buildPropertyRegister(items: PropertyItem[], settings: PropertySettings, scope: string): Promise<ArrayBuffer> {
  const lib = await excel();
  const workbook = new lib.Workbook();
  workbook.created = new Date();
  const sheet = workbook.addWorksheet('ENTRY_DATA', {
    pageSetup: { orientation: 'landscape', paperSize: 5, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true },
    views: [{ state: 'frozen', ySplit: 10 }],
  });

  const widths: Record<number, number> = {
    [COL.no]: 5, [COL.acquiredOn]: 11, [COL.icsNo]: 17, [COL.propertyNo]: 17, [COL.serialNo]: 18, [COL.article]: 18,
    [COL.propertyType]: 15, [COL.description]: 28, [COL.usefulLife]: 10, [COL.source]: 15, [COL.condition]: 13,
    [COL.issuedOn]: 11, [COL.holder]: 24, [COL.position]: 16, [COL.returnedOn]: 11, [COL.returnedHolder]: 20,
    [COL.returnReason]: 18, [COL.reissuedOn]: 11, [COL.reissuedHolder]: 20, [COL.unitCost]: 12, [COL.remarks]: 18,
  };
  for (let col = 1; col <= LAST_COL; col += 1) sheet.getColumn(col).width = widths[col] ?? 8;

  const at = (row: number, col: number) => sheet.getCell(row, col);
  const set = (row: number, col: number, value: CellValue) => { at(row, col).value = value; };

  set(1, COL.unitCost, 'Annex A.4');
  sheet.mergeCells(3, 1, 3, LAST_COL);
  set(3, 1, 'REPORT ON PHYSICAL COUNT OF SEMI-EXPENDABLE PROPERTY (RPCSP)');
  at(3, 1).font = { bold: true, size: 14 };
  at(3, 1).alignment = { horizontal: 'center' };
  set(5, 1, `Entity Name: ${settings.entityName}`);
  set(5, COL.disposedQty, `Fund Cluster : ${settings.fundCluster || '___________________________'}`);
  set(6, 1, `Semi-Expendable Property: ${scope}`);
  set(7, 1, `As at ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`);

  const top: [number, string][] = [
    [COL.no, 'No.'], [COL.acquiredOn, 'Date'], [COL.icsNo, 'Reference'], [COL.article, 'Article'], [COL.propertyType, 'Types of Property'],
    [COL.description, 'Item Description'], [COL.usefulLife, 'Estimated Useful Life'], [COL.source, 'Transferred/Donated'],
    [COL.condition, 'Condition'], [COL.srcCentral, 'Transferred/Donated by'], [COL.condFunctional, 'Condition'],
    [COL.issuedOn, 'Date'], [COL.quantity, 'Issued'], [COL.returnedOn, 'Date'], [COL.returnedQty, 'Returned'],
    [COL.returnReason, 'Reasons'], [COL.reissuedOn, 'Date'], [COL.reissuedQty, 'Re-issued'], [COL.disposedQty, 'Disposed'],
    [COL.balance, 'Balance'], [COL.unitCost, 'Amount'], [COL.remarks, 'Remarks'], [COL.ris, 'DOCUMENTS'],
  ];
  const sub: [number, string][] = [
    [COL.icsNo, 'ICS/RRSP No.'], [COL.propertyNo, 'Semi-Expendable Property No.'], [COL.serialNo, 'Serial Number'],
    [COL.srcCentral, 'Central/Regional Office'], [COL.srcDivision, 'Division Office'], [COL.srcNlc, 'NLC'], [COL.srcLgu, 'PLGU/LGU'],
    [COL.srcMooe, 'MOOE'], [COL.srcOthers, 'PTA/Others'], [COL.condFunctional, 'Functional/Operational'],
    [COL.condRepair, 'Needs Repair'], [COL.condUnserviceable, 'Unserviceable'], [COL.quantity, 'Qty.'], [COL.holder, 'Office/Officer'],
    [COL.position, 'Position'], [COL.returnedQty, 'Qty.'], [COL.returnedHolder, 'Office/Officer'], [COL.reissuedQty, 'Qty.'],
    [COL.reissuedHolder, 'Office/Officer'], [COL.disposedQty, 'Qty.'], [COL.balance, 'Qty.'], [COL.ris, 'RIS'], [COL.ics, 'ICS'], [COL.par, 'PAR'],
  ];
  for (const [col, label] of top) set(9, col, label);
  for (const [col, label] of sub) set(10, col, label);
  for (const col of [COL.no, COL.acquiredOn, COL.article, COL.propertyType, COL.description, COL.usefulLife, COL.source,
    COL.condition, COL.issuedOn, COL.returnedOn, COL.returnReason, COL.reissuedOn, COL.unitCost, COL.remarks]) {
    sheet.mergeCells(9, col, 10, col);
  }
  for (const [from, to] of [[COL.icsNo, COL.serialNo], [COL.srcCentral, COL.srcOthers], [COL.condFunctional, COL.condUnserviceable],
    [COL.quantity, COL.position], [COL.returnedQty, COL.returnedHolder], [COL.reissuedQty, COL.reissuedHolder], [COL.ris, COL.par]]) {
    sheet.mergeCells(9, from, 9, to);
  }
  const thin = { style: 'thin' as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  for (let row = 9; row <= 10; row += 1) {
    sheet.getRow(row).height = row === 10 ? 42 : 20;
    for (let col = 1; col <= LAST_COL; col += 1) {
      const cell = at(row, col);
      cell.font = { bold: true, size: 9 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = border;
    }
  }

  items.forEach((item, index) => {
    const row = 11 + index;
    const transferred = Boolean(item.reissued.holder);
    const firstHolder = item.status === 'available' ? 'AVAILABLE'
      : item.status === 'issued' ? (transferred ? item.returned.holder || item.holder.name : item.holder.name)
        : item.returned.holder || item.holder.name;
    set(row, COL.no, index + 1);
    set(row, COL.acquiredOn, excelDate(item.acquiredOn) || '-');
    set(row, COL.icsNo, item.icsNo || item.propertyNo);
    set(row, COL.propertyNo, item.propertyNo);
    set(row, COL.serialNo, item.serialNo);
    set(row, COL.article, item.article);
    set(row, COL.propertyType, item.propertyType);
    set(row, COL.description, item.description);
    set(row, COL.usefulLife, item.usefulLife);
    set(row, COL.source, item.source);
    set(row, COL.condition, item.condition);
    if (item.source) set(row, COL[SOURCE_COLUMN[item.source]], 'X');
    set(row, COL[CONDITION_COLUMN[item.condition]], 'X');
    set(row, COL.issuedOn, excelDate(item.issuedOn));
    set(row, COL.quantity, item.quantity);
    set(row, COL.holder, firstHolder);
    set(row, COL.position, item.status === 'issued' && !transferred ? item.holder.position : '');
    if (item.returned.holder || item.returned.date) {
      set(row, COL.returnedOn, excelDate(item.returned.date));
      set(row, COL.returnedQty, item.returned.quantity || null);
      set(row, COL.returnedHolder, item.returned.holder);
      set(row, COL.returnReason, item.returned.reason);
    }
    if (transferred) {
      set(row, COL.reissuedOn, excelDate(item.reissued.date));
      set(row, COL.reissuedQty, item.reissued.quantity || item.quantity);
      set(row, COL.reissuedHolder, item.reissued.holder);
    }
    if (item.disposedQuantity) set(row, COL.disposedQty, item.disposedQuantity);
    set(row, COL.balance, Math.max(0, item.quantity - item.disposedQuantity));
    if (item.unitCost) set(row, COL.unitCost, item.unitCost);
    set(row, COL.remarks, item.remarks);
    set(row, COL.ris, item.documents.ris);
    set(row, COL.ics, item.documents.ics);
    set(row, COL.par, item.documents.par);
    for (let col = 1; col <= LAST_COL; col += 1) {
      const cell = at(row, col);
      cell.border = border;
      cell.font = { size: 9 };
      cell.alignment = { vertical: 'middle', wrapText: col === COL.description || col === COL.remarks };
    }
    for (const col of [COL.acquiredOn, COL.issuedOn, COL.returnedOn, COL.reissuedOn]) at(row, col).numFmt = 'mm/dd/yyyy';
    at(row, COL.unitCost).numFmt = '#,##0.00';
  });

  const signRow = 11 + items.length + 4;
  set(signRow, COL.icsNo, 'PREPARED BY:');
  set(signRow, COL.usefulLife, 'NOTED BY:');
  set(signRow + 2, COL.propertyNo, settings.custodian.name);
  set(signRow + 3, COL.propertyNo, settings.custodian.position);
  set(signRow + 2, COL.source, settings.schoolHead.name);
  set(signRow + 3, COL.source, settings.schoolHead.position);
  at(signRow + 2, COL.propertyNo).font = { bold: true };
  at(signRow + 2, COL.source).font = { bold: true };

  return workbook.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
