/**
 * 用户信息类型
 * role 为角色键：内置 admin/manager/operator/viewer，且支持部署后通过权限管理页/运行配置自定义，
 * 故为 string 而非字面量联合；isSuper 由后端按可配置超级角色键（security.superRole）判定。
 */
export interface User {
  id: number;
  username: string;
  role: string;
  isSuper?: boolean;
  department_id: number | null;
  real_name: string | null;
  force_pwd_change: boolean;
}

/**
 * 权限代码枚举
 */
export type PermissionCode = 
  | 'assets:view'
  | 'assets:create'
  | 'assets:update'
  | 'assets:delete'
  | 'assets:import'
  | 'transfers:view'
  | 'transfers:create'
  | 'repairs:view'
  | 'repairs:create'
  | 'scraps:view'
  | 'scraps:create'
  | 'inventory:create'
  | 'categories:view'
  | 'departments:view'
  | 'suppliers:view'
  | 'locations:view'
  | 'users:view'
  | 'users:create'
  | 'logs:view'
  | 'reports:view'
  | 'monitoring:view'
  | '*';

/**
 * 系统配置
 */
export interface SystemConfig {
  system_name: string;
  system_logo: string;
}

/**
 * 资产类别
 */
export interface Category {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

/**
 * 部门信息
 */
export interface Department {
  id: number;
  name: string;
  leader: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
}

/**
 * 供应商信息
 */
export interface Supplier {
  id: number;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
}

/**
 * 存放地点
 */
export interface Location {
  id: number;
  name: string;
  address: string | null;
  parent_id: number | null;
  created_at: string;
}

/**
 * 资产状态枚举
 */
export type AssetStatus = 'in_use' | 'idle' | 'repair' | 'scrapped' | 'transferred';

/**
 * 资产基本项
 */
export interface AssetItem {
  id: number;
  asset_code: string;
  name: string;
  category_id: number;
  category_name?: string;
  department_id: number;
  department_name?: string;
  status: AssetStatus;
  purchase_date: string;
  price: number;
  location?: string;
}

/**
 * 资产完整信息
 */
export interface Asset extends AssetItem {
  category?: Category;
  department?: Department;
  supplier?: Supplier;
  specifications: string;
  warranty_period: string | null;
  manufacturer: string | null;
  notes: string | null;
  images: string[];
}

/**
 * 资产创建/更新表单数据
 */
export interface AssetFormData {
  asset_code: string;
  name: string;
  category_id: number;
  department_id: number;
  status: AssetStatus;
  purchase_date: string;
  price: number;
  location: string | null;
  specifications: string;
  warranty_period: string | null;
  manufacturer: string | null;
  notes: string | null;
  images: string[];
  supplier_id?: number | null;
}

/**
 * 业务统计摘要
 */
export interface AssetSummary {
  totalAssets: number;
  totalValue: number;
  byStatus: Array<{ status: AssetStatus; count: number }>;
  byCategory: Array<{ name: string; count: number }>;
  byDepartment: Array<{ name: string; count: number }>;
}

/**
 * 调拨记录
 */
export interface Transfer {
  id: number;
  asset_id: number;
  asset_code: string;
  from_department_id: number;
  from_department_name: string;
  to_department_id: number;
  to_department_name: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  applicant_id: number;
  applicant_name: string;
  approver_id: number | null;
  approver_name: string | null;
  applied_at: string;
  approved_at: string | null;
}

/**
 * 维修记录
 */
export interface Repair {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name: string;
  problem_desc: string;
  repair_desc: string;
  cost: number;
  status: 'pending' | 'ongoing' | 'completed';
  technician: string | null;
  start_date: string | null;
  end_date: string | null;
  applied_at: string;
}

/**
 * 报废记录
 */
export interface Scrap {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name: string;
  scrap_reason: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  approver: string | null;
  applied_at: string;
}

/**
 * 盘点记录
 */
export interface Inventory {
  id: number;
  inventory_no: string;
  department_id: number;
  department_name: string;
  status: 'draft' | 'ongoing' | 'completed';
  creator: string;
  created_at: string;
  completed_at: string | null;
}

/**
 * 用户管理表单
 */
export interface UserForm {
  username: string;
  password?: string;
  real_name: string;
  /** 角色键，支持内置与自定义角色（见权限管理页） */
  role: string;
  department_id: number | null;
}

/**
 * 操作日志
 */
export interface OperationLog {
  id: number;
  operation: string;
  user_id: number;
  username: string;
  ip_address: string;
  created_at: string;
}
