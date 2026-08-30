// P3-1 多数据库方言翻译层：SQLite 方言 → MySQL / SQL Server
// 设计为纯函数，可独立单测；配合 dbManager 使用，路由层零改动。
//
// 覆盖模式：
// 1. datetime('now','localtime') / datetime('now')  → NOW() / GETDATE()
// 2. INSERT OR IGNORE INTO                          → INSERT IGNORE INTO（MySQL）；MSSQL 明确报错
// 3. ON CONFLICT(col...) DO UPDATE SET a=excluded.b → ON DUPLICATE KEY UPDATE b=VALUES(b)（MySQL）
// 4. LIMIT n OFFSET m（含 ? 参数形式）               → MSSQL OFFSET/FETCH；参数顺序自动翻转
// 5. ? 占位符 → MSSQL @pN（由 translate 返回的 sql 直接替换）

const ERR_PREFIX = '[方言翻译]';

export function translateSqliteSql(sql, target) {
  if (target === 'sqlite' || target === 'access') return { sql, swapLimitParams: false };
  let out = sql;
  let swapLimitParams = false;

  // 1. datetime 函数
  out = out.replace(/datetime\(\s*'now'\s*,\s*'localtime'\s*\)/gi, target === 'mysql' ? 'NOW()' : 'GETDATE()');
  out = out.replace(/datetime\(\s*'now'\s*\)/gi, target === 'mysql' ? 'NOW()' : 'GETDATE()');

  // 2. INSERT OR IGNORE
  if (/INSERT\s+OR\s+IGNORE\s+INTO/i.test(out)) {
    if (target === 'mysql') {
      out = out.replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT IGNORE INTO');
    } else {
      throw new Error(`${ERR_PREFIX} MSSQL 不支持 INSERT OR IGNORE（冲突跳过语义），请改用 MERGE 或先查后插`);
    }
  }

  // 3. ON CONFLICT ... DO UPDATE SET ... excluded.x
  const onConflictRe = /ON\s+CONFLICT\s*\(([^)]+)\)\s*DO\s+UPDATE\s+SET\s+([\s\S]+?)(?=;|$)/i;
  const m = out.match(onConflictRe);
  if (m) {
    if (target === 'mysql') {
      // 把 "colA = excluded.colB, colC = excluded.colD" 转为 "colB = VALUES(colB), colD = VALUES(colD)"
      const sets = m[2]
        .split(',')
        .map((pair) => pair.trim())
        .filter(Boolean)
        .map((pair) => {
          const eq = pair.indexOf('=');
          const lhs = pair.slice(0, eq).trim().replace(/^excluded\./i, '');
          const rhs = pair.slice(eq + 1).trim().replace(/^excluded\./i, '');
          return `${lhs} = VALUES(${rhs})`;
        })
        .join(', ');
      out = out.replace(onConflictRe, `ON DUPLICATE KEY UPDATE ${sets}`);
    } else {
      throw new Error(`${ERR_PREFIX} MSSQL 不支持 ON CONFLICT DO UPDATE，请改用 MERGE`);
    }
  }

  // 4. LIMIT / OFFSET → MSSQL OFFSET-FETCH
  if (target === 'mssql') {
    const limitRe = /\bLIMIT\s+(\?|\d+)(\s+OFFSET\s+(\?|\d+))?/i;
    const lm = out.match(limitRe);
    if (lm) {
      const hasOrder = /\bORDER\s+BY\b[\s\S]*$/i.test(out.slice(0, out.length - (out.length - out.indexOf(lm[0])))) ||
        /\bORDER\s+BY\b/i.test(out.slice(0, lm.index));
      let replacement;
      if (lm[2]) {
        // LIMIT ? OFFSET ? → OFFSET ?(offset) FETCH NEXT ?(limit)，参数顺序翻转
        replacement = `OFFSET ${lm[3]} ROWS FETCH NEXT ${lm[1]} ROWS ONLY`;
        if (lm[1] === '?' && lm[3] === '?') swapLimitParams = true;
      } else {
        replacement = `OFFSET 0 ROWS FETCH NEXT ${lm[1]} ROWS ONLY`;
      }
      let prefix = out.slice(0, lm.index);
      let suffix = out.slice(lm.index + lm[0].length);
      if (!hasOrder) {
        // MSSQL OFFSET-FETCH 必须有 ORDER BY，缺失时补一个恒定排序键
        prefix = prefix.replace(/\s+$/, '') + ' ORDER BY (SELECT NULL)';
      }
      out = prefix.replace(/\s+$/, '') + ' ' + replacement + suffix;
    }
    // 5. ? → @pN
    let pi = 0;
    out = out.replace(/\?/g, () => `@p${pi++}`);
  }

  return { sql: out, swapLimitParams };
}

export default translateSqliteSql;
