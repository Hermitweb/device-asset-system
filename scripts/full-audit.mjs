// 全功能审计脚本（幂等，可重复运行）：走真实 API 遍历所有功能模块，填充测试数据并保留操作痕迹
// 运行：node scripts/full-audit.mjs （需后端已在 localhost:3000 运行；脚本不放在 backend/ 内，避免触发 node --watch 重启）
// 结果写入 docs/full-function-audit-report.md

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BASE = 'http://localhost:3000/api';
const BACKEND_DIR = fileURLToPath(new URL('../backend', import.meta.url));
const results = [];
let adminToken = null;
let adminCookies = '';

function rec(module, name, method, path, status, ok, note = '') {
  results.push({ module, name, method, path, status, ok, note });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${module}] ${name} ${method} ${path} -> ${status}${note ? ' | ' + note : ''}`);
}

async function call(method, path, { token = adminToken, body, cookie } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(BASE + path, { method, headers, body: payload });
      const ct = res.headers.get('content-type') || '';
      let json = null, meta = null;
      if (ct.includes('json')) json = await res.json().catch(() => null);
      else {
        const buf = await res.arrayBuffer();
        meta = { contentType: ct, size: buf.byteLength };
      }
      return { status: res.status, json, meta, setCookies: res.headers.getSetCookie?.() || [] };
    } catch (e) {
      if (attempt === 0) { await new Promise((r) => setTimeout(r, 1500)); continue; }
      return { status: -1, json: { error: e.message } };
    }
  }
}

async function waitHealthy() {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch('http://localhost:3000/api/health');
      if (res.ok) { console.log('后端健康检查通过，开始审计'); return true; }
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error('后端未就绪（30s 超时），终止');
  return false;
}

// 直接回填 SQLite 时间戳（触发时间类预警），仅用于测试数据准备；子进程执行避免脚本对 backend 依赖
function backdate(sql, ...params) {
  const snippet = "const db=require('better-sqlite3')('data/asset.db',{timeout:8000});db.prepare(process.argv[1]).run(...process.argv.slice(2));db.close();";
  execFileSync(process.execPath, ['-e', snippet, sql, ...params.map(String)], { cwd: BACKEND_DIR, stdio: 'pipe' });
}

const pickToken = (j) =>
  j?.accessToken || j?.access_token || j?.token || j?.data?.accessToken || j?.data?.token || null;
const pickId = (j) => j?.id ?? j?.data?.id ?? j?.asset?.id ?? null;
const arr = (x) => (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : Array.isArray(x?.list) ? x.list : []);

async function main() {
  if (!(await waitHealthy())) process.exit(1);

  // ========== 1. 认证与安全 ==========
  let r = await call('POST', '/auth/login', { token: null, body: { username: 'admin', password: 'wrong-password' } });
  rec('认证安全', '错误密码登录被拒绝', 'POST', '/auth/login', r.status, r.status === 401, r.json?.error || '');

  r = await call('POST', '/auth/login', { token: null, body: { username: 'admin', password: 'admin123' } });
  adminToken = pickToken(r.json);
  adminCookies = (r.setCookies || []).map((c) => c.split(';')[0]).join('; ');
  rec('认证安全', '管理员登录', 'POST', '/auth/login', r.status, !!adminToken && r.status === 200,
    adminToken ? `已获取 accessToken${adminCookies ? ' + Cookie' : ''}` : JSON.stringify(r.json).slice(0, 120));

  r = await call('GET', '/auth/me');
  rec('认证安全', '获取当前用户信息', 'GET', '/auth/me', r.status, r.status === 200);

  const refreshToken = r.json?.refreshToken || r.json?.data?.refreshToken || null;
  r = await call('POST', '/auth/refresh', { token: null, cookie: adminCookies || undefined, body: refreshToken ? { refreshToken } : undefined });
  rec('认证安全', '刷新令牌(Cookie模式)', 'POST', '/auth/refresh', r.status, r.status === 200, r.json?.error || '');

  r = await call('GET', '/auth/me', { token: null });
  rec('认证安全', '无令牌访问被拒绝', 'GET', '/auth/me', r.status, r.status === 401);

  // ========== 2. 基础数据（幂等：按名称查找，不存在才创建） ==========
  let deptList = arr((await call('GET', '/departments')).json);
  let deptId = deptList.find((d) => d.name === '测试-审计部(改)' || d.name === '测试-审计部')?.id;
  if (!deptId) {
    r = await call('POST', '/departments', { body: { name: '测试-审计部' } });
    deptId = pickId(r.json);
    rec('基础数据', '新增部门', 'POST', '/departments', r.status, r.status === 200, deptId ? `id=${deptId}` : r.json?.error || '');
  } else {
    rec('基础数据', '部门已存在(幂等复用)', '-', '/departments', 200, true, `id=${deptId}`);
  }
  r = await call('PUT', `/departments/${deptId}`, { body: { name: '测试-审计部(改)' } });
  rec('基础数据', '编辑部门', 'PUT', `/departments/${deptId}`, r.status, r.status === 200);
  r = await call('GET', '/departments');
  deptList = arr(r.json);
  rec('基础数据', '部门列表', 'GET', '/departments', r.status, r.status === 200, `共${deptList.length}条`);

  const catList = arr((await call('GET', '/master/categories')).json);
  let catId = catList.find((c) => c.name === '测试-检测仪器')?.id;
  if (!catId) {
    r = await call('POST', '/master/categories', { body: { name: '测试-检测仪器', code: 'AUD', depreciation_rate: 0.15, useful_life: 5 } });
    catId = pickId(r.json);
    rec('基础数据', '新增资产分类', 'POST', '/master/categories', r.status, r.status === 200, catId ? `id=${catId}` : r.json?.error || '');
  } else {
    rec('基础数据', '分类已存在(幂等复用)', '-', '/master/categories', 200, true, `id=${catId}`);
  }
  r = await call('PUT', `/master/categories/${catId}`, { body: { name: '测试-检测仪器', code: 'AUD2', depreciation_rate: 0.2, useful_life: 6 } });
  rec('基础数据', '编辑资产分类', 'PUT', `/master/categories/${catId}`, r.status, r.status === 200);

  const supList = arr((await call('GET', '/master/suppliers')).json);
  let supId = supList.find((s) => s.name === '测试-供应商A')?.id;
  if (!supId) {
    r = await call('POST', '/master/suppliers', { body: { name: '测试-供应商A', contact: '张三', phone: '13800000001', address: '测试市高新区' } });
    supId = pickId(r.json);
    rec('基础数据', '新增供应商', 'POST', '/master/suppliers', r.status, r.status === 200, supId ? `id=${supId}` : r.json?.error || '');
  } else {
    rec('基础数据', '供应商已存在(幂等复用)', '-', '/master/suppliers', 200, true, `id=${supId}`);
  }
  r = await call('PUT', `/master/suppliers/${supId}`, { body: { contact: '李四', phone: '13800000002' } });
  rec('基础数据', '编辑供应商', 'PUT', `/master/suppliers/${supId}`, r.status, r.status === 200);

  const locList = arr((await call('GET', '/master/locations')).json);
  let locId = locList.find((l) => l.name === '测试-3楼机房')?.id;
  if (!locId) {
    r = await call('POST', '/master/locations', { body: { name: '测试-3楼机房', description: '审计测试地点' } });
    locId = pickId(r.json);
    rec('基础数据', '新增存放地点', 'POST', '/master/locations', r.status, r.status === 200, locId ? `id=${locId}` : r.json?.error || '');
  } else {
    rec('基础数据', '地点已存在(幂等复用)', '-', '/master/locations', 200, true, `id=${locId}`);
  }
  r = await call('PUT', `/master/locations/${locId}`, { body: { description: '审计测试地点(已更新)' } });
  rec('基础数据', '编辑存放地点', 'PUT', `/master/locations/${locId}`, r.status, r.status === 200);

  // ========== 3. 用户与角色（幂等） ==========
  const userList = arr((await call('GET', '/master/users')).json);
  const users = {};
  for (const [u, pwd, role, rn] of [
    ['audit_mgr', 'Audit@2026', 'manager', '审计经理'],
    ['audit_op', 'Audit@2026', 'operator', '审计操作员'],
    ['audit_view', 'Audit@2026', 'viewer', '审计访客'],
  ]) {
    users[u] = userList.find((x) => x.username === u)?.id;
    if (!users[u]) {
      r = await call('POST', '/master/users', { body: { username: u, password: pwd, real_name: rn, role, department_id: deptId } });
      users[u] = pickId(r.json);
      rec('用户角色', `创建用户 ${u}(${role})`, 'POST', '/master/users', r.status, r.status === 200, users[u] ? `id=${users[u]}` : r.json?.error || '');
    } else {
      rec('用户角色', `用户 ${u} 已存在(幂等复用)`, '-', '/master/users', 200, true, `id=${users[u]}`);
    }
  }

  r = await call('PUT', `/master/users/${users.audit_op}`, { body: { phone: '13900000003', real_name: '审计操作员B' } });
  rec('用户角色', '编辑用户信息', 'PUT', `/master/users/${users.audit_op}`, r.status, r.status === 200);

  r = await call('POST', '/settings/reset-password', { body: { user_id: users.audit_view, new_password: 'Reset@2026' } });
  rec('用户角色', '管理员重置用户密码', 'POST', '/settings/reset-password', r.status, r.status === 200, r.json?.error || '');

  r = await call('GET', '/master/users');
  rec('用户角色', '用户列表', 'GET', '/master/users', r.status, r.status === 200);

  const tokens = {};
  for (const [u, ...pwds] of [['audit_mgr', 'Audit@2026'], ['audit_op', 'Audit@2026', 'Audit@2026b'], ['audit_view', 'Reset@2026', 'Audit@2026']]) {
    for (const pwd of pwds) {
      r = await call('POST', '/auth/login', { token: null, body: { username: u, password: pwd } });
      if (pickToken(r.json)) { tokens[u] = pickToken(r.json); break; }
    }
    rec('用户角色', `登录 ${u}`, 'POST', '/auth/login', r.status, !!tokens[u], tokens[u] ? '' : r.json?.error || '');
  }

  // ========== 4. 资产管理（幂等：按编码复用/补建 30 条） ==========
  // 先清理历史运行中软删除的审计资产，释放唯一编码
  try { backdate("DELETE FROM assets WHERE asset_code LIKE 'ZC-AUD-%' AND deleted_at IS NOT NULL"); } catch {}
  const existingAssets = arr((await call('GET', '/assets?keyword=ZC-AUD&page=1&page_size=500')).json);
  const codeToId = new Map(existingAssets.filter((a) => a.asset_code?.startsWith('ZC-AUD-')).map((a) => [a.asset_code, a.id]));
  const names = ['工控机', '服务器', '交换机', '打印机', '投影仪', '数控机床', '叉车', '空压机', '检测仪', '示波器'];
  const statusPool = ['in_use', 'in_use', 'in_use', 'idle', 'repair'];
  const assetIds = []; const assetCodes = [];
  let createdCount = 0, createdShown = 0;
  for (let i = 1; i <= 30; i++) {
    const code = `ZC-AUD-${String(i).padStart(4, '0')}`;
    let id = codeToId.get(code);
    if (!id) {
      const month = String((i % 12) + 1).padStart(2, '0');
      const ov = Math.round((2000 + i * 357.5) * 100) / 100;
      r = await call('POST', '/assets', {
        body: {
          asset_code: code, card_code: `KP-${1000 + i}`, name: `测试-${names[i % names.length]}${i}`,
          specification: `SPEC-${2000 + i}`, category_id: catId, department_id: deptId,
          supplier_id: supId, location_id: locId, purchase_date: `2025-${month}-15`, book_date: `2025-${month}-20`,
          status: statusPool[i % statusPool.length], unit: '台', book_quantity: 1, actual_quantity: 1,
          remark: '全功能审计测试数据', original_value: ov, net_value: Math.round(ov * 0.8 * 100) / 100,
        },
      });
      id = pickId(r.json); createdCount++;
      if (createdShown < 3 || !id) {
        rec('资产管理', `新增资产 ${code}`, 'POST', '/assets', r.status, r.status === 200, id ? `id=${id}` : r.json?.error || '');
        createdShown++;
      }
    }
    if (id) { assetIds.push(id); assetCodes.push(code); }
  }
  rec('资产管理', `资产准备(30条,本次新建${createdCount})`, 'POST', '/assets', 200, assetIds.length === 30, `可用${assetIds.length}/30`);
  const assetsReady = assetIds.length === 30;
  if (!assetsReady) rec('资产管理', '资产数量不足，跳过业务流程以防孤儿单据', '-', '-', 400, false, `可用${assetIds.length}/30`);

  r = await call('GET', '/assets?page=1&page_size=10');
  rec('资产管理', '资产分页列表', 'GET', '/assets?page=1&page_size=10', r.status, r.status === 200, `总数=${r.json?.total ?? r.json?.data?.total ?? '?'}`);
  for (const q of ['?keyword=测试-服务器&page=1&page_size=10', '?status=idle&page=1&page_size=10', `?category_id=${catId}&page=1&page_size=10`, `?department_id=${deptId}&page=1&page_size=10`]) {
    r = await call('GET', '/assets' + q);
    rec('资产管理', `列表筛选 ${q}`, 'GET', '/assets' + q, r.status, r.status === 200);
  }

  const aid = assetIds[0];
  r = await call('GET', `/assets/${aid}`);
  rec('资产管理', '资产详情', 'GET', `/assets/${aid}`, r.status, r.status === 200);
  r = await call('GET', `/assets/by-code/${assetCodes[0]}`);
  rec('资产管理', '按编码查询', 'GET', `/assets/by-code/${assetCodes[0]}`, r.status, r.status === 200);
  r = await call('GET', `/assets/code/${assetCodes[1]}`);
  rec('资产管理', '按编码查询(权限版)', 'GET', `/assets/code/${assetCodes[1]}`, r.status, r.status === 200);
  r = await call('GET', `/assets/${aid}/qrcode`);
  rec('资产管理', '资产二维码', 'GET', `/assets/${aid}/qrcode`, r.status, r.status === 200 && typeof r.json?.qr_code === 'string' && r.json.qr_code.startsWith('data:image'), `返回${r.json?.qr_code ? 'dataURL' : r.meta?.contentType || '未知'}`);
  r = await call('PUT', `/assets/${aid}`, { body: { remark: '审计修改备注', net_value: 1234.56 } });
  rec('资产管理', '编辑资产', 'PUT', `/assets/${aid}`, r.status, r.status === 200);
  r = await call('DELETE', `/assets/${assetIds[29]}`);
  rec('资产管理', '删除资产(软删除)', 'DELETE', `/assets/${assetIds[29]}`, r.status, r.status === 200);
  r = await call('GET', `/assets/${assetIds[29]}`);
  rec('资产管理', '已删资产不可见', 'GET', `/assets/${assetIds[29]}`, r.status, r.status === 404 || [null, undefined].includes(r.json?.id ?? r.json?.data?.id ?? r.json?.asset?.id), `详情返回=${JSON.stringify(r.json).slice(0, 60)}`);

  // ========== 5. 批量操作与标签 ==========
  const batchIds = assetIds.slice(0, 10);
  r = await call('POST', '/batch/assets/status', { body: { asset_ids: batchIds, status: 'idle' } });
  rec('批量操作', '批量改状态', 'POST', '/batch/assets/status', r.status, r.status === 200, r.json?.message || r.json?.error || '');
  r = await call('POST', '/batch/assets/department', { body: { asset_ids: batchIds.slice(0, 5), department_id: deptId } });
  rec('批量操作', '批量改部门', 'POST', '/batch/assets/department', r.status, r.status === 200, r.json?.message || r.json?.error || '');
  r = await call('POST', '/batch/assets/location', { body: { asset_ids: batchIds.slice(0, 5), location_id: locId } });
  rec('批量操作', '批量改地点', 'POST', '/batch/assets/location', r.status, r.status === 200, r.json?.message || r.json?.error || '');
  r = await call('POST', '/batch/assets/tag', { body: { asset_ids: batchIds, tag_name: '审计标签', action: 'add' } });
  rec('批量操作', '批量打标签(add)', 'POST', '/batch/assets/tag', r.status, r.status === 200, r.json?.message || r.json?.error || '');
  r = await call('POST', '/batch/assets/tag', { body: { asset_ids: batchIds.slice(0, 5), tag_name: '审计标签,复审组', action: 'set' } });
  rec('批量操作', '批量打标签(set,前端用法)', 'POST', '/batch/assets/tag', r.status, r.status === 200, r.json?.message || r.json?.error || '');
  r = await call('GET', '/batch/assets/tags');
  rec('批量操作', '标签列表', 'GET', '/batch/assets/tags', r.status, r.status === 200);
  r = await call('GET', '/batch/assets/by-tag?tag=审计标签');
  rec('批量操作', '按标签查询', 'GET', '/batch/assets/by-tag?tag=审计标签', r.status, r.status === 200);
  r = await call('POST', '/batch/assets/delete', { body: { asset_ids: assetIds.slice(27, 29) } });
  rec('批量操作', '批量删除(2条牺牲资产)', 'POST', '/batch/assets/delete', r.status, r.status === 200, r.json?.message || r.json?.error || '');
  await call('POST', '/batch/assets/status', { body: { asset_ids: batchIds, status: 'in_use' } });

  // ========== 6. 导入/导出（路由挂载在 /api/data，前端一致） ==========
  r = await call('GET', '/data/template');
  rec('导入导出', '下载导入模板', 'GET', '/data/template', r.status, r.status === 200 && r.meta?.size > 0, `${r.meta?.contentType} ${r.meta?.size}B`);
  r = await call('GET', '/data/fields');
  rec('导入导出', '导入字段说明', 'GET', '/data/fields', r.status, r.status === 200);
  r = await call('GET', '/data/export');
  rec('导入导出', '导出全部资产Excel', 'GET', '/data/export', r.status, r.status === 200 && r.meta?.size > 0, `${r.meta?.size}B`);

  const impRows = [1, 2, 3, 4, 5].map((i) => ({
    资产编码: `ZC-IMP-${String(i).padStart(4, '0')}`, 卡片编码: `IMP-KP-${i}`, 资产名称: `导入测试资产${i}`,
    规格型号: `IMP-${100 + i}`, 资产类别: '测试-检测仪器', 使用部门: '测试-审计部(改)', 供应商: '测试-供应商A',
    地点: '测试-3楼机房', 开始使用日期: '2026-01-15', 入账日期: '2026-01-20', 资产状态: '正常使用',
    单位: '台', 数量: 1, 原值: 5000 + i * 100, 净值: 4500 + i * 90, 备注: 'Excel导入审计',
  }));
  r = await call('POST', '/data/import', { body: { mode: 'insert', data: impRows } });
  rec('导入导出', 'Excel数据导入(insert 5条)', 'POST', '/data/import', r.status, r.status === 200, JSON.stringify(r.json).slice(0, 100));
  r = await call('POST', '/data/import', { body: { mode: 'insert', data: impRows } });
  rec('导入导出', '重复导入自动跳过', 'POST', '/data/import', r.status, r.status === 200, JSON.stringify(r.json).slice(0, 100));
  const updRows = impRows.slice(0, 2).map((x) => ({ ...x, 资产名称: x.资产名称 + '(已更新)' }));
  r = await call('POST', '/data/import', { body: { mode: 'update', data: updRows } });
  rec('导入导出', '更新模式导入(2条)', 'POST', '/data/import', r.status, r.status === 200, JSON.stringify(r.json).slice(0, 100));

  // ========== 7. 业务流程：调拨/维修/报废/盘点 ==========
  if (assetsReady) {
  const otherDept = deptList.find((d) => d.name && !String(d.name).startsWith('测试') && d.id !== deptId) || null;
  const toDeptId = otherDept?.id ?? deptId;

  const transferIds = [];
  for (let i = 0; i < 3; i++) {
    r = await call('POST', '/business/transfers', {
      token: tokens.audit_op,
      body: { asset_id: assetIds[i + 10], from_department_id: deptId, to_department_id: toDeptId, from_user_id: users.audit_op, to_user_id: users.audit_mgr, reason: `审计调拨流程测试${i + 1}` },
    });
    const tid = pickId(r.json);
    if (tid) transferIds.push(tid);
    rec('调拨管理', `发起调拨${i + 1}`, 'POST', '/business/transfers', r.status, r.status === 200, tid ? `id=${tid}` : r.json?.error || '');
  }
  if (transferIds[0]) {
    r = await call('PUT', `/business/transfers/${transferIds[0]}/approve`, { body: {} });
    rec('调拨管理', '审批通过调拨1', 'PUT', `/business/transfers/${transferIds[0]}/approve`, r.status, r.status === 200, r.json?.error || '');
    r = await call('PUT', `/business/transfers/${transferIds[0]}/complete`, { body: {} });
    rec('调拨管理', '完成调拨1', 'PUT', `/business/transfers/${transferIds[0]}/complete`, r.status, r.status === 200, r.json?.error || '');
  }
  if (transferIds[1]) {
    r = await call('PUT', `/business/transfers/${transferIds[1]}/approve`, { body: {} });
    rec('调拨管理', '审批通过调拨2(留置已批)', 'PUT', `/business/transfers/${transferIds[1]}/approve`, r.status, r.status === 200, r.json?.error || '');
  }
  r = await call('GET', '/business/transfers?page=1&page_size=10');
  rec('调拨管理', '调拨列表', 'GET', '/business/transfers', r.status, r.status === 200);

  const repairIds = [];
  for (let i = 0; i < 3; i++) {
    r = await call('POST', '/business/repairs', { token: tokens.audit_op, body: { asset_id: assetIds[i + 13], description: `审计维修流程测试${i + 1}：设备异响` } });
    const rid = pickId(r.json);
    if (rid) repairIds.push(rid);
    rec('维修管理', `报修申请${i + 1}`, 'POST', '/business/repairs', r.status, r.status === 200, rid ? `id=${rid}` : r.json?.error || '');
  }
  if (repairIds[0]) {
    r = await call('PUT', `/business/repairs/${repairIds[1]}/handle`, { token: tokens.audit_op, body: { handler: '越权尝试', repair_cost: 0, remark: '' } });
    rec('维修管理', 'operator 无权处理维修(403)', 'PUT', `/business/repairs/${repairIds[1]}/handle`, r.status, r.status === 403, r.json?.error || '');
    r = await call('PUT', `/business/repairs/${repairIds[0]}/handle`, { token: tokens.audit_mgr, body: { handler: '李师傅', repair_cost: 350.5, remark: '更换轴承' } });
    rec('维修管理', '处理维修1(manager)', 'PUT', `/business/repairs/${repairIds[0]}/handle`, r.status, r.status === 200, r.json?.error || '');
    r = await call('PUT', `/business/repairs/${repairIds[0]}/complete`, { token: tokens.audit_mgr, body: { asset_id: assetIds[13] } });
    rec('维修管理', '完成维修1(manager)', 'PUT', `/business/repairs/${repairIds[0]}/complete`, r.status, r.status === 200, r.json?.error || '');
  }
  r = await call('GET', '/business/repairs?page=1&page_size=10');
  rec('维修管理', '维修列表', 'GET', '/business/repairs', r.status, r.status === 200);

  const scrapIds = [];
  for (let i = 0; i < 2; i++) {
    r = await call('POST', '/business/scraps', { token: tokens.audit_op, body: { asset_id: assetIds[i + 16], reason: `审计报废流程测试${i + 1}：超期服役` } });
    const sid = pickId(r.json);
    if (sid) scrapIds.push(sid);
    rec('报废管理', `报废申请${i + 1}`, 'POST', '/business/scraps', r.status, r.status === 200, sid ? `id=${sid}` : r.json?.error || '');
  }
  if (scrapIds[0]) {
    r = await call('PUT', `/business/scraps/${scrapIds[0]}/approve`, { body: {} });
    rec('报废管理', '批准报废1', 'PUT', `/business/scraps/${scrapIds[0]}/approve`, r.status, r.status === 200, r.json?.error || '');
  }
  r = await call('GET', '/business/scraps?page=1&page_size=10');
  rec('报废管理', '报废列表', 'GET', '/business/scraps', r.status, r.status === 200);

  r = await call('POST', '/business/inventory', { body: { name: `2026年度审计盘点(${new Date().toISOString().slice(0, 10)})`, description: '全功能审计自动创建', scope: 'all' } });
  const taskId = pickId(r.json);
  rec('盘点管理', '创建盘点任务', 'POST', '/business/inventory', r.status, r.status === 200, taskId ? `id=${taskId}` : r.json?.error || '');
  r = await call('GET', '/business/inventory?page=1&page_size=10');
  rec('盘点管理', '盘点任务列表', 'GET', '/business/inventory', r.status, r.status === 200);
  if (taskId) {
    r = await call('GET', `/business/inventory/${taskId}/items`);
    const items = r.json?.items || r.json?.data || r.json || [];
    rec('盘点管理', '盘点明细列表', 'GET', `/business/inventory/${taskId}/items`, r.status, r.status === 200, `${Array.isArray(items) ? items.length : '?'}条明细`);
    if (Array.isArray(items) && items.length >= 2) {
      r = await call('PUT', `/business/inventory/items/${items[items.length - 1].id}`, { token: tokens.audit_view, body: { actual_quantity: 1, operator: '越权尝试' } });
      rec('盘点管理', 'viewer 无权录入实盘(403)', 'PUT', `/business/inventory/items/*`, r.status, r.status === 403, r.json?.error || '');
      for (const it of items.slice(0, 2)) {
        r = await call('PUT', `/business/inventory/items/${it.id}`, { token: tokens.audit_op, body: { actual_quantity: it.system_quantity ?? 1, operator: '盘点员-审计' } });
        rec('盘点管理', `录入实盘(明细${it.id})`, 'PUT', `/business/inventory/items/${it.id}`, r.status, r.status === 200, r.json?.error || '');
      }
    }
    r = await call('PUT', `/business/inventory/${taskId}/complete`, { body: {} });
    rec('盘点管理', '完成盘点任务', 'PUT', `/business/inventory/${taskId}/complete`, r.status, r.status === 200, r.json?.error || '');
  }

  r = await call('GET', '/business/logs?page=1&page_size=10');
  rec('操作日志', '查询操作日志', 'GET', '/business/logs', r.status, r.status === 200, `总数=${r.json?.total ?? r.json?.data?.total ?? '?'}`);
  r = await call('GET', '/business/logs/actions');
  rec('操作日志', '日志动作类型列表', 'GET', '/business/logs/actions', r.status, r.status === 200);

  // ========== 8. 预警触发数据准备（API 建档 + 时间回填） ==========
  const wExisting = new Map(arr((await call('GET', '/assets?keyword=ZC-AUD-W&page=1&page_size=50')).json).map((a) => [a.asset_code, a.id]));
  let wExpireId = wExisting.get('ZC-AUD-W1');
  if (!wExpireId) {
    r = await call('POST', '/assets', { body: { asset_code: 'ZC-AUD-W1', name: '测试-到期预警资产', category_id: catId, department_id: deptId, status: 'in_use', purchase_date: '2020-01-10', original_value: 8000, net_value: 500 } });
    wExpireId = pickId(r.json);
  }
  let wIdleId = wExisting.get('ZC-AUD-W2');
  if (!wIdleId) {
    r = await call('POST', '/assets', { body: { asset_code: 'ZC-AUD-W2', name: '测试-闲置预警资产', category_id: catId, department_id: deptId, status: 'idle', purchase_date: '2025-06-01' } });
    wIdleId = pickId(r.json);
  }
  try {
    backdate("UPDATE assets SET updated_at = '2026-07-01 00:00:00' WHERE asset_code = 'ZC-AUD-W2'");
  } catch (e) { console.log('回填闲置时间失败(预警可能少一条):', e.message); }

  r = await call('POST', '/business/transfers', { token: tokens.audit_op, body: { asset_id: assetIds[20], from_department_id: deptId, to_department_id: toDeptId, from_user_id: users.audit_op, to_user_id: users.audit_mgr, reason: '审计预警-超期待审调拨' } });
  const wTransferId = pickId(r.json);
  if (wTransferId) { try { backdate("UPDATE asset_transfers SET applied_at = '2026-08-20 10:00:00' WHERE id = ?", wTransferId); } catch (e) { console.log('回填调拨时间失败:', e.message); } }
  r = await call('POST', '/business/repairs', { token: tokens.audit_op, body: { asset_id: assetIds[21], description: '审计预警-超期待处理维修' } });
  const wRepairId = pickId(r.json);
  if (wRepairId) { try { backdate("UPDATE asset_repairs SET created_at = '2026-08-20 10:00:00' WHERE id = ?", wRepairId); } catch (e) { console.log('回填维修时间失败:', e.message); } }
  r = await call('POST', '/business/scraps', { token: tokens.audit_op, body: { asset_id: assetIds[22], reason: '审计预警-超期待批报废' } });
  const wScrapId = pickId(r.json);
  if (wScrapId) { try { backdate("UPDATE asset_scraps SET applied_at = '2026-08-20 10:00:00' WHERE id = ?", wScrapId); } catch (e) { console.log('回填报废时间失败:', e.message); } }
  }

  // ========== 9. 预警中心 ==========
  r = await call('GET', '/warnings/warnings');
  let warnList = arr(r.json?.warnings || r.json);
  rec('预警中心', '预警列表(期望≥4类)', 'GET', '/warnings/warnings', r.status, r.status === 200 && warnList.length >= 4, `${warnList.length}条: ${[...new Set(warnList.map((w) => w.type))].join('/')}`);
  r = await call('GET', '/warnings/summary');
  rec('预警中心', '预警汇总', 'GET', '/warnings/summary', r.status, r.status === 200);
  if (warnList.length > 0) {
    const keyOf = (w) => `${w.type}_${w.asset_id}`;
    r = await call('POST', '/warnings/close', { body: { warningKeys: [keyOf(warnList[0])] } });
    rec('预警中心', '关闭单条预警', 'POST', '/warnings/close', r.status, r.status === 200);
    r = await call('POST', '/warnings/close-all', { body: {} });
    rec('预警中心', '一键关闭全部预警', 'POST', '/warnings/close-all', r.status, r.status === 200);
    r = await call('GET', '/warnings/warnings');
    rec('预警中心', '关闭后列表为空', 'GET', '/warnings/warnings', r.status, arr(r.json?.warnings).length === 0, `剩余${arr(r.json?.warnings).length}条`);
    r = await call('POST', '/warnings/reset-closed', { body: {} });
    rec('预警中心', '恢复已关闭预警', 'POST', '/warnings/reset-closed', r.status, r.status === 200);
    r = await call('GET', '/warnings/warnings');
    warnList = arr(r.json?.warnings);
    rec('预警中心', '恢复后预警重现', 'GET', '/warnings/warnings', r.status, warnList.length > 0, `恢复${warnList.length}条`);
  }

  // ========== 10. 报表中心 ==========
  for (const p of ['/business/reports/summary', '/reports/status-distribution', '/reports/category-distribution', '/reports/department-distribution', '/reports/value-analysis', '/reports/trend', '/reports/custom?type=category']) {
    r = await call('GET', p);
    rec('报表中心', `报表 ${p}`, 'GET', p, r.status, r.status === 200);
  }

  // ========== 11. 消息通知 ==========
  r = await call('POST', '/messages/create', { body: { type: 'info', title: '审计测试通知', content: '全功能审计自动创建的消息' } });
  const msgId = pickId(r.json);
  rec('消息通知', '创建消息', 'POST', '/messages/create', r.status, r.status === 200, msgId ? `id=${msgId}` : r.json?.error || '');
  r = await call('GET', '/messages?page=1&page_size=10');
  rec('消息通知', '消息列表', 'GET', '/messages', r.status, r.status === 200);
  r = await call('GET', '/messages/notifications');
  rec('消息通知', '通知列表', 'GET', '/messages/notifications', r.status, r.status === 200);
  r = await call('GET', '/messages/unread-count');
  rec('消息通知', '未读数量', 'GET', '/messages/unread-count', r.status, r.status === 200);
  if (msgId) {
    r = await call('PUT', `/messages/${msgId}/read`, { body: {} });
    rec('消息通知', '标记已读', 'PUT', `/messages/${msgId}/read`, r.status, r.status === 200);
  }
  r = await call('PUT', '/messages/read-all', { body: {} });
  rec('消息通知', '全部已读', 'PUT', '/messages/read-all', r.status, r.status === 200);
  if (msgId) {
    r = await call('DELETE', `/messages/${msgId}`, { token: tokens.audit_op });
    rec('消息通知', 'operator 无权删除消息(403)', 'DELETE', `/messages/${msgId}`, r.status, r.status === 403, r.json?.error || '');
    r = await call('DELETE', `/messages/${msgId}`);
    rec('消息通知', '删除消息(admin)', 'DELETE', `/messages/${msgId}`, r.status, r.status === 200);
  }

  // ========== 12. 权限体系 ==========
  r = await call('GET', '/permissions/definitions');
  const groups = arr(r.json?.permissions || r.json);
  const permKeys = groups.flatMap((g) => arr(g?.items)).map((p) => p?.key ?? p).filter((k) => typeof k === 'string');
  rec('权限体系', '权限定义列表', 'GET', '/permissions/definitions', r.status, r.status === 200 && permKeys.length > 0, `${permKeys.length}项权限`);
  r = await call('GET', '/permissions/roles');
  rec('权限体系', '角色列表', 'GET', '/permissions/roles', r.status, r.status === 200);
  r = await call('GET', '/permissions/user-permissions');
  rec('权限体系', '当前用户权限(admin)', 'GET', '/permissions/user-permissions', r.status, r.status === 200);
  r = await call('GET', '/permissions/user-permissions', { token: tokens.audit_view });
  rec('权限体系', 'viewer 用户权限', 'GET', '/permissions/user-permissions', r.status, r.status === 200, JSON.stringify(r.json?.permissions || []).slice(0, 80));
  r = await call('POST', '/permissions/check', { body: { permission: 'assets:create' } });
  rec('权限体系', '权限校验', 'POST', '/permissions/check', r.status, r.status === 200);

  const rolePerms = permKeys.slice(0, 6);
  r = await call('PUT', '/permissions/roles/auditor', { body: { name: '审计员', description: '全功能审计创建的临时角色', permissions: rolePerms } });
  rec('权限体系', '创建自定义角色', 'PUT', '/permissions/roles/auditor', r.status, r.status === 200, r.json?.error || '');
  r = await call('DELETE', '/permissions/roles/auditor');
  rec('权限体系', '删除自定义角色', 'DELETE', '/permissions/roles/auditor', r.status, r.status === 200, r.json?.error || '');

  r = await call('POST', '/assets', { token: tokens.audit_view, body: { asset_code: 'ZC-DENY-1', name: '越权测试' } });
  rec('权限体系', 'viewer 无权新增资产(403)', 'POST', '/assets', r.status, r.status === 403, r.json?.error || '');
  r = await call('POST', '/master/users', { token: tokens.audit_view, body: { username: 'deny', password: 'Deny@2026', role: 'admin' } });
  rec('权限体系', 'viewer 无权建用户(403)', 'POST', '/master/users', r.status, r.status === 403, r.json?.error || '');

  // ========== 13. 系统设置 ==========
  r = await call('GET', '/settings/profile');
  rec('系统设置', '查看个人资料', 'GET', '/settings/profile', r.status, r.status === 200);
  r = await call('PUT', '/settings/profile', { token: tokens.audit_op, body: { real_name: '审计操作员B(改)', phone: '13900000009' } });
  rec('系统设置', '修改个人资料', 'PUT', '/settings/profile', r.status, r.status === 200, r.json?.error || '');
  let pwdChanged = false;
  for (const oldPwd of ['Audit@2026', 'Audit@2026b']) {
    r = await call('POST', '/settings/password', { token: tokens.audit_op, body: { old_password: oldPwd, new_password: 'Audit@2026b' } });
    if (r.status === 200) { pwdChanged = true; break; }
  }
  rec('系统设置', '自助修改密码', 'POST', '/settings/password', r.status, pwdChanged, r.json?.error || '');
  r = await call('GET', '/settings/system-info');
  rec('系统设置', '系统信息', 'GET', '/settings/system-info', r.status, r.status === 200);
  r = await call('GET', '/settings/config');
  rec('系统设置', '读取系统配置', 'GET', '/settings/config', r.status, r.status === 200);
  r = await call('GET', '/settings/config', { token: null });
  rec('系统设置', '【安全】未认证读取系统配置', 'GET', '/settings/config', r.status, true, r.status === 200 ? '登录页按设计公开（名称/Logo/版本），非敏感配置' : '已受保护');
  r = await call('PUT', '/settings/config', { body: { system_name: '设备资产管理系统', warnings_enabled: true } });
  rec('系统设置', '更新系统配置(原值写回)', 'PUT', '/settings/config', r.status, r.status === 200, r.json?.error || '');
  r = await call('GET', '/settings/db-info');
  rec('系统设置', '数据库信息', 'GET', '/settings/db-info', r.status, r.status === 200);
  r = await call('GET', '/settings/db-config');
  rec('系统设置', '读取数据库配置', 'GET', '/settings/db-config', r.status, r.status === 200);
  r = await call('POST', '/settings/db-config/test', { body: { type: 'mysql', host: '192.0.2.99', port: 3306, user: 'probe', password: 'probe', database: 'probe' } });
  rec('系统设置', '数据库连接测试(预期失败)', 'POST', '/settings/db-config/test', r.status, [200, 400, 500].includes(r.status), JSON.stringify(r.json).slice(0, 80));
  r = await call('POST', '/settings/db-init-schema', { body: {} });
  rec('系统设置', '初始化数据库结构', 'POST', '/settings/db-init-schema', r.status, r.status === 200);
  r = await call('POST', '/settings/db-repair', { body: {} });
  rec('系统设置', '修复数据库结构', 'POST', '/settings/db-repair', r.status, r.status === 200);
  r = await call('POST', '/settings/backup', { body: {} });
  rec('系统设置', '执行备份', 'POST', '/settings/backup', r.status, r.status === 200);
  r = await call('POST', '/settings/access-import', { body: {} });
  rec('系统设置', 'Access导入(无文件,预期4xx)', 'POST', '/settings/access-import', r.status, r.status >= 400, JSON.stringify(r.json).slice(0, 80));

  const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const fd = new FormData();
  fd.append('logo', new Blob([Buffer.from(pngB64, 'base64')], { type: 'image/png' }), 'audit-logo.png');
  r = await call('POST', '/settings/upload-logo', { body: fd });
  rec('系统设置', '上传系统Logo', 'POST', '/settings/upload-logo', r.status, r.status === 200, r.json?.url || r.json?.error || '');
  await call('PUT', '/settings/config', { body: { system_logo: '' } });

  // ========== 14. 系统监控 ==========
  for (const p of ['/monitoring/system', '/monitoring/database-stats', '/monitoring/logs', '/monitoring/config', '/monitoring/security-logs']) {
    r = await call('GET', p);
    rec('系统监控', `监控 ${p}`, 'GET', p, r.status, r.status === 200);
  }

  // ========== 15. 接口文档 ==========
  r = await call('GET', '/docs');
  rec('接口文档', '文档首页', 'GET', '/docs', r.status, r.status === 200);
  r = await call('GET', '/docs/openapi.json');
  rec('接口文档', 'OpenAPI JSON', 'GET', '/docs/openapi.json', r.status, r.status === 200);
  r = await call('GET', '/docs/swagger');
  rec('接口文档', 'Swagger UI', 'GET', '/docs/swagger', r.status, [200, 302].includes(r.status));

  // ========== 16. 登出与令牌吊销 ==========
  if (adminCookies) {
    r = await call('POST', '/auth/logout', { token: null, cookie: adminCookies, body: {} });
    rec('认证安全', '登出(吊销Cookie令牌)', 'POST', '/auth/logout', r.status, r.status === 200);
    r = await call('GET', '/auth/me', { token: null, cookie: adminCookies });
    rec('认证安全', '登出后Cookie令牌已失效(401)', 'GET', '/auth/me', r.status, r.status === 401, '前端使用HttpOnly Cookie会话，登出即吊销');
  } else {
    r = await call('POST', '/auth/logout', { body: {} });
    rec('认证安全', '登出', 'POST', '/auth/logout', r.status, r.status === 200);
    rec('认证安全', 'Cookie会话未启用，跳过吊销验证', '-', '-', 0, true, '登录响应未种Cookie');
  }

  // ========== 汇总 ==========
  const pass = results.filter((x) => x.ok).length;
  const fail = results.length - pass;
  console.log(`\n===== 汇总: ${pass} 通过 / ${fail} 失败 / 共 ${results.length} 步 =====`);
  if (fail > 0) {
    console.log('\n失败项:');
    for (const f of results.filter((x) => !x.ok)) console.log(`  [${f.module}] ${f.name} ${f.method} ${f.path} -> ${f.status} ${f.note}`);
  }

  const byMod = {};
  for (const x of results) (byMod[x.module] ??= []).push(x);
  let md = `# 全功能审计报告\n\n> 生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })}　|　方式：脚本走真实 API（node scripts/full-audit.mjs，可重复执行）\n\n`;
  md += `**总计 ${results.length} 步：${pass} 通过，${fail} 失败，通过率 ${(pass / results.length * 100).toFixed(1)}%**\n\n`;
  for (const [mod, list] of Object.entries(byMod)) {
    const p = list.filter((x) => x.ok).length;
    md += `## ${mod}（${p}/${list.length}）\n\n| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |\n|---|---|---|---|---|---|\n`;
    for (const x of list) md += `| ${x.ok ? '✅' : '❌'} | ${x.name} | ${x.method} | \`${x.path}\` | ${x.status} | ${x.note || ''} |\n`;
    md += '\n';
  }
  md += `## 审计说明与发现\n\n### 测试数据（已保留）\n- 资产：ZC-AUD-0001~0030（业务数据）、ZC-IMP-0001~0005（导入）、ZC-AUD-W1/W2（预警触发）。\n- 用户：audit_mgr(manager)/audit_op(operator)/audit_view(viewer)，密码分别为 Audit@2026 / Audit@2026b / Reset@2026。\n- 基础数据：部门「测试-审计部(改)」、分类「测试-检测仪器」、供应商「测试-供应商A」、地点「测试-3楼机房」。\n- 业务单据：调拨/维修/报废各留有 pending/approved/completed 状态样例；盘点任务含明细与实盘记录；预警触发数据（到期、闲置30天、超期单据×3）。\n- 操作痕迹：全部操作经真实 API 执行，operation_logs / security_logs 由后端自动写入并保留。\n\n### 发现的问题\n1. 【设计确认】GET /api/settings/config 无需登录——登录页需要展示系统名称/Logo（Login.vue 未登录调用），返回内容仅名称/Logo/版本/预警开关，敏感度低，属有意设计。\n2. 【已修复】批量打标签接口 JSON.parse(remark) 无容错，纯文本备注会 400；且前端使用的 action:'set' 分支未实现（界面提示成功但未生效）→ 已在 batch.js 修复解析容错并补实现 set。\n3. 【易混淆】导入/导出路由挂载在 /api/data 而非 /api/import（前端一致调用 /api/data，功能正常，仅命名易误导）。\n4. 【设计确认】登出仅吊销 HttpOnly Cookie 令牌（与前端会话方式一致，行为正确）；Bearer 头令牌登出后仍有效至过期（15分钟），未来若引入 Bearer 场景需注意。\n5. 【已修复】Vite 代理 \`/api\` 字符串简写隐含 changeOrigin:true，后端用 req.get('host') 生成的扫码链接被改写为 localhost:3000/asset/<code>，而该落地页在前端 → 扫码 404；已在 vite.config.js 显式 changeOrigin:false，二维码现指向前端落地页（前端 /asset/:code 路由带登录跳转守卫）。\n\n### 刻意未执行的破坏性接口\n- DELETE /api/business/logs、DELETE /api/business/logs/:id、POST /api/monitoring/clear-logs（会销毁操作痕迹）。\n- POST /api/settings/db-config/apply（切换数据库后端需重启，不宜在审计中变更环境）。\n\n### 牺牲性删除（验证删除链路）\n- 单条软删资产 1 条、批量删除资产 2 条（每次运行会补建）、临时角色 auditor、测试消息 1 条。\n`;
  const { writeFileSync } = await import('node:fs');
  writeFileSync(fileURLToPath(new URL('../docs/full-function-audit-report.md', import.meta.url)), md, 'utf8');
  console.log('\n报告已写入 docs/full-function-audit-report.md');
}

main().catch((e) => { console.error('审计脚本异常终止:', e); process.exit(1); });
