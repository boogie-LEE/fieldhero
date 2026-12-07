export type Customer = {
  id: string;
  user_id: string;
  business_id?: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
  whatsapp_opt_in?: boolean;
  created_at: string;
};

export type Employee = {
  id: string;
  user_id: string;
  business_id?: string;
  auth_user_id?: string | null;
  name: string;
  email?: string;
  phone?: string;
  role: string;
  hourly_rate: number;
  active: boolean;
  working_start?: string;
  working_end?: string;
  created_at: string;
};

export type Job = {
  id: string;
  user_id: string;
  business_id?: string;
  customer_id: string;
  assigned_employee_id?: string | null;
  title: string;
  description?: string;
  status: string;
  scheduled_date?: string;
  scheduled_time?: string;
  address?: string;
  estimated_hours: number;
  actual_hours: number;
  labor_rate: number;
  material_cost: number;
  before_photo_url?: string | null;
  after_photo_url?: string | null;
  approval_status: string;
  auto_invoice?: boolean;
  approval_notes?: string | null;
  created_at: string;
};

export type Quote = {
  id: string;
  user_id: string;
  business_id?: string;
  customer_id: string;
  job_id?: string | null;
  quote_number?: string;
  line_items: LineItem[];
  subtotal: number;
  tax: number;
  total: number;
  status: string;
  notes?: string;
  valid_until?: string;
  created_at: string;
};

export type Invoice = {
  id: string;
  user_id: string;
  business_id?: string;
  customer_id: string;
  job_id?: string | null;
  invoice_number?: string;
  line_items: LineItem[];
  subtotal: number;
  tax: number;
  total: number;
  amount_paid: number;
  status: string;
  due_date?: string;
  paid_at?: string | null;
  created_at: string;
};

export type LineItem = {
  description: string;
  qty: number;
  rate: number;
};

export type Profile = {
  id: string;
  full_name?: string;
};
