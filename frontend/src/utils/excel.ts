import ExcelJS from 'exceljs';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function cellText(value: any): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    // 用本地时区取日期部分：toISOString 会转 UTC，UTC+8 下日期会差一天
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'object') {
    // 富文本 { richText/richText... } / 超链接 { text, hyperlink } / 公式 { formula, result }
    if ('result' in value) return cellText(value.result);
    if ('text' in value) return String(value.text ?? '');
    if (Array.isArray(value.richText)) return value.richText.map((r: any): string => r.text ?? '').join('');
    return '';
  }
  return String(value);
}

/**
 * 解析上传的 Excel 文件：首行为表头，返回以表头为键的行对象数组。
 * 日期单元格统一转为 YYYY-MM-DD 字符串；空行丢弃。
 */
export async function parseSheetRows(arrayBuffer: ArrayBuffer): Promise<any[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  const headers: Record<number, string> = {};
  ws.getRow(1).eachCell((cell, colNumber) => {
    headers[colNumber] = cellText(cell.value).trim();
  });

  const rows: any[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, string> = {};
    let hasValue = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const v = cellText(cell.value);
      obj[key] = v;
      if (v !== '') hasValue = true;
    });
    if (hasValue) rows.push(obj);
  });
  return rows;
}

/**
 * 以行对象数组生成 xlsx 并触发浏览器下载。
 */
export async function downloadRowsAsExcel(rows: any[], sheetName: string, filename: string): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  if (rows.length > 0) {
    ws.columns = Object.keys(rows[0]).map((k) => ({ header: k, key: k, width: 18 }));
    rows.forEach((r) => ws.addRow(r));
  }
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
