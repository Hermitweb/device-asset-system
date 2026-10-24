/**
 * 共享类型定义 - 用于前后端类型安全通信
 */

// ========== 用户相关类型 ==========
export interface User {
  id: number;
  username: string;
  password: string; // Should be hashed with bcrypt
  real_name?: string;
  role: UserRole;
  department_id?: number;
  status: 'active' | 'disabled';
  last_login_at?: number;
  created_at: number;
  updated_at?: number;
}

export enum UserRole {
  ADMINISTRATOR = 'administrator',
  ASSET_MANAGER = 'asset_manager',
  OPERATOR = 'operator',
  VIEWER = 'viewer'
}

// ========== 资产相关类型 ==========
export interface Asset {
  id: number;
  asset_code: string; // Unique
  asset_name: string;
  category_id: number;
  department_id: number;
  location_id?: number;
  supplier_id?: number;
  status: AssetStatus;
  purchase_date: string; // ISO date
  price: number;
  warranty_period?: number; // months
  current_user_id?: number;
  transfer_count?: number;
  remark?: string;
  deleted_at?: number;
  created_at: number;
}

export enum AssetStatus {
  AVAILABLE = 'available',
  ASSIGNED = 'assigned',
  REPAIRING = 'repairing',
  TRANSFERRING = 'transferring',
  SCRAPPED = 'scrapped'
}

// ========== 部门相关类型 ==========
export interface Department {
  id: number;
  name: string;
  parent_id?: number;
  leader?: string;
  phone?: string;
  email?: string;
  address?: string;
  created_at: number;
}

// ========== 供应商相关类型 ==========
export interface Supplier {
  id: number;
  name: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
  remark?: string;
  created_at: number;
}

// ========== 地点相关类型 ==========
export interface Location {
  id: number;
  name: string;
  type: 'building' | 'floor' | 'room' | 'area';
  parent_id?: number;
  capacity?: number;
  remark?: string;
  created_at: number;
}

// ========== 分类相关类型 ==========
export interface Category {
  id: number;
  name: string;
  code: string;
  parent_id?: number;
  icon?: string;
  color?: string;
  remark?: string;
  created_at: number;
}

// ========== 调拨相关类型 ==========
export interface TransferRecord {
  id: number;
  asset_id: number;
  from_department_id: number;
  to_department_id: number;
  from_user_id?: number;
  to_user_id?: number;
  status: TransferStatus;
  reason?: string;
  approved_by?: number;
  approved_at?: number;
  completed_at?: number;
  remark?: string;
  created_at: number;
}

export enum TransferStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  COMPLETED = 'completed',
  REJECTED = 'rejected'
}

// ========== 维修相关类型 ==========
export interface RepairRecord {
  id: number;
  asset_id: number;
  issue_description: string;
  estimated_cost?: number;
  actual_cost?: number;
  repair_company?: string;
  status: RepairStatus;
  priority: Priority;
  started_at?: number;
  completed_at?: number;
  remark?: string;
  created_by: number;
  created_at: number;
}

export enum RepairStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  PENDING_APPROVAL = 'pending_approval',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

// ========== 报废相关类型 ==========
export interface ScrapRecord {
  id: number;
  asset_id: number;
  scrap_reason: string;
  scrap_value?: number;
  disposal_method?: string;
  status: ScrapStatus;
  approved_by?: number;
  approved_at?: number;
  disposed_at?: number;
  remark?: string;
  created_by: number;
  created_at: number;
}

export enum ScrapStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  DISPOSED = 'disposed',
  REJECTED = 'rejected'
}

// ========== 优先级枚举 ==========
export enum Priority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent'
}

// ========== 盘点相关类型 ==========
export interface InventoryTask {
  id: number;
  task_name: string;
  scope_type: 'all' | 'department' | 'category';
  scope_ids: number[];
  status: 'draft' | 'started' | 'completed' | 'cancelled';
  start_date: string;
  end_date: string;
  completed_at?: number;
  completed_by?: number;
  remark?: string;
  created_by: number;
  created_at: number;
}

export interface InventoryItem {
  id: number;
  task_id: number;
  asset_id: number;
  inventory_status: 'matched' | 'missing' | 'extra';
  quantity?: number;
  remark?: string;
  created_at: number;
}

// ========== 操作日志类型 ==========
export interface OperationLog {
  id: number;
  user_id: number;
  module: string;
  action: string;
  ip_address: string;
  user_agent?: string;
  request_data?: object;
  response_status: number;
  duration_ms?: number;
  created_at: number;
}

// ========== 通用 DTO 类型 ==========
export interface PaginationParams {
  page?: number;
  page_size?: number;
  sort_by?: string;
  order?: 'asc' | 'desc';
}

export interface PaginationResult<T> {
  list: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

// ========== API 响应类型 ==========
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp?: number;
}

// ========== System Config ==========
export interface SystemConfig {
  system_name: string;
  system_logo?: string;
  copyright_text?: string;
  warning_enabled?: boolean;
  auto_backup_enabled?: boolean;
  backup_frequency?: 'daily' | 'weekly' | 'monthly';
  alert_email?: string;
  alert_phone?: string;
}
