import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { parseSheetRows } from '../excel';

// exceljs 迁移的往返测试：写入 → 解析，保证导入链路不因换库而失真
describe('parseSheetRows', () => {
  const build = async (addRows) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('资产模板');
    addRows(ws);
    return wb.xlsx.writeBuffer();
  };

  it('按首行表头解析数据行，日期单元格转为 YYYY-MM-DD', async () => {
    const buf = await build((ws) => {
      ws.addRow(['资产编码', '资产名称', '开始使用日期']);
      ws.addRow(['1001', '示例资产', new Date('2025-01-01T00:00:00Z')]);
    });
    const rows = await parseSheetRows(buf);
    expect(rows).toHaveLength(1);
    expect(rows[0]['资产编码']).toBe('1001');
    expect(rows[0]['资产名称']).toBe('示例资产');
    expect(rows[0]['开始使用日期']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('跳过整行为空的行，保留部分为空的行', async () => {
    const buf = await build((ws) => {
      ws.addRow(['资产编码', '资产名称']);
      ws.addRow(['1001', '有名字']);
      ws.addRow(['1002', '']);
      ws.addRow([null, null]);
    });
    const rows = await parseSheetRows(buf);
    expect(rows).toHaveLength(2);
    expect(rows[1]['资产编码']).toBe('1002');
    expect(rows[1]['资产名称']).toBe('');
  });

  it('空工作表返回空数组', async () => {
    const buf = await build(() => {});
    expect(await parseSheetRows(buf)).toEqual([]);
  });
});
