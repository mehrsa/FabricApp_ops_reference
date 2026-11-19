export interface WorkOrderRecord {
  id: string;
  orderNumber: string;
  customer: string;
  product: string;
  region: string;
  status: string;
  amount: number;
  notes: string;
  createdAt: Date;
  owner_id: string;
}

export interface MembershipRecord {
  id: string;
  userId: string;
  appRole: string;
}

export type UniversalAppSchema = {
  WorkOrder: WorkOrderRecord;
  Membership: MembershipRecord;
};

export interface AssistantResult {
  status: 'success' | 'not-configured' | 'error';
  answer: string;
  sources: { id: string; label: string }[];
  truncated: boolean;
}
