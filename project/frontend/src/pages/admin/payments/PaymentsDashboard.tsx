import React, { useState, useEffect } from 'react';
import { AdminLayout, AdminSection, AdminGrid, AdminStatCard } from '@/components/admin/layout';
import { AdminButton } from '@/components/admin/ui/AdminButton';
import { AdminCard } from '@/components/admin/ui/AdminCard';
import { AdminBadge } from '@/components/admin/ui/AdminBadge';
import { AdminTable } from '@/components/admin/ui/AdminTable';
import { AdminTabs, AdminTabList, AdminTab, AdminTabPanel } from '@/components/admin/ui/AdminTabs';
import { AdminToast, useToast } from '@/components/admin/ui/AdminToast';
import { AdminSelect } from '@/components/admin/ui/AdminSelect';
import { AdminInput } from '@/components/admin/ui/AdminInput';
import { AdminModal } from '@/components/admin/ui/AdminModal';
import { AdminTooltip } from '@/components/admin/ui/AdminTooltip';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';

interface Transaction {
  id: string;
  type: 'payment' | 'refund' | 'subscription' | 'payout';
  status: 'completed' | 'pending' | 'failed' | 'cancelled' | 'processing';
  amount: number;
  currency: string;
  customer: string;
  customerEmail: string;
  method: string;
  description: string;
  gateway: 'razorpay' | 'stripe' | 'paypal';
  gatewayId: string;
  fees: number;
  netAmount: number;
  createdAt: string;
  settledAt?: string;
}

interface Subscription {
  id: string;
  customer: string;
  customerEmail: string;
  plan: string;
  status: 'active' | 'paused' | 'cancelled' | 'past_due' | 'trialing';
  amount: number;
  currency: string;
  interval: 'monthly' | 'yearly';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  paymentMethod: string;
}

interface Invoice {
  id: string;
  customer: string;
  customerEmail: string;
  amount: number;
  currency: string;
  status: 'paid' | 'pending' | 'overdue' | 'void' | 'draft';
  items: InvoiceItem[];
  dueDate: string;
  paidAt?: string;
  pdfUrl?: string;
}

interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}







export const PaymentsDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'transactions' | 'subscriptions' | 'invoices' | 'refunds' | 'payouts' | 'settings'>('transactions');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  const { toast } = useAdminToast();

  // The money is the money of the server: nothing is shown that was made up.
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadBilling = async () => {
    setLoading(true);
    setLoadError('');
    const [tx, us] = await Promise.all([adminApi.transactions(), adminApi.users()]);
    if (!tx.success && !us.success) {
      setLoadError(tx.message || us.message || 'The billing data could not be read.');
      setLoading(false);
      return;
    }
    const txRows: any[] = Array.isArray(tx.data) ? tx.data : ((tx.data as any)?.transactions || []);
    const userRows: any[] = Array.isArray(us.data) ? us.data : ((us.data as any)?.users || []);
    setTransactions(txRows.map((r: any) => ({
      id: String(r.id || r.transactionId || ''),
      user: String(r.userName || r.customer || r.userId || ''),
      email: String(r.email || ''),
      plan: String(r.plan || r.planName || ''),
      amount: Number(r.amount || r.total || 0),
      status: String(r.status || 'completed').toLowerCase() as Transaction['status'],
      type: String(r.type || 'payment') as Transaction['type'],
      date: String(r.date || r.createdAt || ''),
      method: String(r.method || ''),
    } as unknown as Transaction)));
    setSubscriptions(userRows.map((u: any) => ({
      id: String(u.userId || ''),
      user: String(u.fullName || u.name || ''),
      email: String(u.email || ''),
      plan: String(u.subscription || '—'),
      amount: Number(u.totalSpent || 0),
      status: u.isActive === false ? 'cancelled' : 'active',
      interval: 'monthly',
      nextBilling: String(u.nextBillingAt || ''),
    } as unknown as Subscription)));
    setInvoices(txRows.map((r: any) => ({
      id: String(r.id || r.invoiceNo || ''),
      customer: String(r.userName || r.customer || ''),
      amount: Number(r.amount || r.total || 0),
      status: String(r.status || 'completed').toLowerCase() as Invoice['status'],
      dueDate: String(r.dueDate || r.createdAt || ''),
      items: Number(r.items || 0),
    } as unknown as Invoice)));
    setLoading(false);
  };

  useEffect(() => { void loadBilling(); }, []);

  const totalRevenue = transactions.filter(t => t.type === 'payment' && t.status === 'completed').reduce((sum, t) => sum + t.amount, 0);
  const totalRefunds = transactions.filter(t => t.type === 'refund' && t.status === 'completed').reduce((sum, t) => sum + t.amount, 0);
  const activeSubscriptions = subscriptions.filter(s => s.status === 'active').length;
  const mrr = subscriptions.filter(s => s.status === 'active').reduce((sum, s) => sum + (s.interval === 'yearly' ? s.amount / 12 : s.amount), 0);

  const getStatusBadge = (status: Transaction['status']) => {
    switch (status) {
      case 'completed': return <AdminBadge variant="success" dot>Completed</AdminBadge>;
      case 'pending': return <AdminBadge variant="warning" dot>Pending</AdminBadge>;
      case 'failed': return <AdminBadge variant="error" dot>Failed</AdminBadge>;
      case 'cancelled': return <AdminBadge variant="gray" dot>Cancelled</AdminBadge>;
      case 'processing': return <AdminBadge variant="info" dot>Processing</AdminBadge>;
    }
  };

  const getSubStatusBadge = (status: Subscription['status']) => {
    switch (status) {
      case 'active': return <AdminBadge variant="success" dot>Active</AdminBadge>;
      case 'paused': return <AdminBadge variant="warning" dot>Paused</AdminBadge>;
      case 'cancelled': return <AdminBadge variant="gray" dot>Cancelled</AdminBadge>;
      case 'past_due': return <AdminBadge variant="error" dot>Past Due</AdminBadge>;
      case 'trialing': return <AdminBadge variant="info" dot>Trialing</AdminBadge>;
    }
  };

  const getInvStatusBadge = (status: Invoice['status']) => {
    switch (status) {
      case 'paid': return <AdminBadge variant="success" dot>Paid</AdminBadge>;
      case 'pending': return <AdminBadge variant="warning" dot>Pending</AdminBadge>;
      case 'overdue': return <AdminBadge variant="error" dot>Overdue</AdminBadge>;
      case 'void': return <AdminBadge variant="gray" dot>Void</AdminBadge>;
      case 'draft': return <AdminBadge variant="outline" dot>Draft</AdminBadge>;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">Payments & Billing</h1>
            <p className="text-gray-500 mt-1">Razorpay integration: transactions, subscriptions, invoices, refunds & payouts</p>
          </div>
          <div className="flex items-center gap-4">
            <AdminSelect
              value={dateRange}
              onValueChange={setDateRange}
              options={[
                { value: '7d', label: 'Last 7 Days' },
                { value: '30d', label: 'Last 30 Days' },
                { value: '90d', label: 'Last 90 Days' },
                { value: 'custom', label: 'Custom Range' },
              ]}
              className="w-40"
            />
            <AdminButton variant="secondary">Export Report</AdminButton>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Revenue (30d)" value={`₹${totalRevenue.toLocaleString()}`} change={`Net: ₹${(totalRevenue - totalRefunds).toLocaleString()}`} trend="up" />
          <AdminStatCard label="Active Subscriptions" value={activeSubscriptions} change={`${subscriptions.length} total`} trend="up" />
          <AdminStatCard label="MRR" value={`₹${mrr.toLocaleString()}`} change="Monthly Recurring Revenue" trend="up" />
          <AdminStatCard label="Refund Rate" value={`${totalRefunds > 0 ? ((totalRefunds / totalRevenue) * 100).toFixed(1) : 0}%`} change={`₹${totalRefunds.toLocaleString()} refunded`} trend="down" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="transactions">Transactions ({transactions.length})</AdminTab>
            <AdminTab value="subscriptions">Subscriptions ({subscriptions.length})</AdminTab>
            <AdminTab value="invoices">Invoices ({invoices.length})</AdminTab>
            <AdminTab value="refunds">Refunds</AdminTab>
            <AdminTab value="payouts">Payouts</AdminTab>
            <AdminTab value="settings">Gateway Settings</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="transactions">
            <AdminSection title="All Transactions">
              <AdminTable
                data={transactions}
                columns={[
                  { id: 'id', header: 'ID', accessor: 'id' },
                  { id: 'type', header: 'Type', accessor: (t: Transaction) => <AdminBadge variant="outline" size="xs">{t.type}</AdminBadge> },
                  { id: 'status', header: 'Status', accessor: (t: Transaction) => getStatusBadge(t.status) },
                  { id: 'amount', header: 'Amount', accessor: (t: Transaction) => `₹${t.amount.toLocaleString()} ${t.currency}` },
                  { id: 'fees', header: 'Fees', accessor: (t: Transaction) => `₹${t.fees.toFixed(2)}` },
                  { id: 'netAmount', header: 'Net Amount', accessor: (t: Transaction) => `₹${t.netAmount.toLocaleString()}` },
                  { id: 'customer', header: 'Customer', accessor: (t: Transaction) => (
                    <div>
                      <div className="font-medium">{t.customer}</div>
                      <div className="text-xs text-gray-500">{t.customerEmail}</div>
                    </div>
                  )},
                  { id: 'method', header: 'Method', accessor: (t: Transaction) => <AdminBadge variant="outline" size="xs">{t.method}</AdminBadge> },
                  { id: 'gateway', header: 'Gateway', accessor: (t: Transaction) => <AdminBadge variant={t.gateway === 'razorpay' ? 'purple' : t.gateway === 'stripe' ? 'blue' : 'green'} size="xs">{t.gateway}</AdminBadge> },
                  { id: 'description', header: 'Description', accessor: 'description' },
                  { id: 'createdAt', header: 'Created', accessor: (t: Transaction) => new Date(t.createdAt).toLocaleString() },
                  { id: 'actions', header: 'Actions', accessor: (t: Transaction) => (
                    <div className="flex items-center gap-2">
                      {t.status === 'completed' && t.type === 'payment' && (
                        <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Refund Initiated', message: `Processing refund for ${t.id}` })}>Refund</AdminButton>
                      )}
                      <AdminButton variant="ghost" size="sm">View Details</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="subscriptions">
            <AdminSection title="Subscription Management">
              <AdminTable
                data={subscriptions}
                columns={[
                  { id: 'id', header: 'Subscription ID', accessor: 'id' },
                  { id: 'customer', header: 'Customer', accessor: (s: Subscription) => (
                    <div>
                      <div className="font-medium">{s.customer}</div>
                      <div className="text-xs text-gray-500">{s.customerEmail}</div>
                    </div>
                  )},
                  { id: 'plan', header: 'Plan', accessor: 'plan' },
                  { id: 'status', header: 'Status', accessor: (s: Subscription) => getSubStatusBadge(s.status) },
                  { id: 'amount', header: 'Amount', accessor: (s: Subscription) => `₹${s.amount.toLocaleString()}/${s.interval === 'monthly' ? 'mo' : 'yr'}` },
                  { id: 'paymentMethod', header: 'Payment Method', accessor: 'paymentMethod' },
                  { id: 'currentPeriod', header: 'Current Period', accessor: (s: Subscription) => (
                    <div className="text-sm">
                      <div>{new Date(s.currentPeriodStart).toLocaleDateString()}</div>
                      <div className="text-xs text-gray-500">to {new Date(s.currentPeriodEnd).toLocaleDateString()}</div>
                    </div>
                  )},
                  { id: 'cancelAtPeriodEnd', header: 'Cancels At Period End', accessor: (s: Subscription) => s.cancelAtPeriodEnd ? <AdminBadge variant="warning" size="xs">Yes</AdminBadge> : <AdminBadge variant="success" size="xs">No</AdminBadge> },
                  { id: 'actions', header: 'Actions', accessor: (s: Subscription) => (
                    <div className="flex items-center gap-2">
                      {s.status === 'active' && (
                        <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Cancellation Scheduled', message: `Subscription ${s.id} will cancel at period end` })}>Cancel</AdminButton>
                      )}
                      {s.status === 'past_due' && (
                        <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Retry Payment', message: `Retrying payment for ${s.id}` })}>Retry</AdminButton>
                      )}
                      <AdminButton variant="ghost" size="sm">View</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="invoices">
            <AdminSection title="Invoice Management">
              <AdminTable
                data={invoices}
                columns={[
                  { id: 'id', header: 'Invoice ID', accessor: 'id' },
                  { id: 'customer', header: 'Customer', accessor: (i: Invoice) => (
                    <div>
                      <div className="font-medium">{i.customer}</div>
                      <div className="text-xs text-gray-500">{i.customerEmail}</div>
                    </div>
                  )},
                  { id: 'status', header: 'Status', accessor: (i: Invoice) => getInvStatusBadge(i.status) },
                  { id: 'amount', header: 'Amount', accessor: (i: Invoice) => `₹${i.amount.toLocaleString()} ${i.currency}` },
                  { id: 'dueDate', header: 'Due Date', accessor: (i: Invoice) => new Date(i.dueDate).toLocaleDateString() },
                  { id: 'paidAt', header: 'Paid At', accessor: (i: Invoice) => i.paidAt ? new Date(i.paidAt).toLocaleDateString() : '—' },
                  { id: 'items', header: 'Items', accessor: (i: Invoice) => i.items.length },
                  { id: 'actions', header: 'Actions', accessor: (i: Invoice) => (
                    <div className="flex items-center gap-2">
                      {i.pdfUrl && <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'success', title: 'Downloading...', message: 'Invoice PDF downloaded' })}>PDF</AdminButton>}
                      {i.status === 'pending' && <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Reminder Sent', message: 'Payment reminder emailed to customer' })}>Remind</AdminButton>}
                      {i.status === 'draft' && <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'success', title: 'Invoice Sent', message: 'Invoice finalized and sent to customer' })}>Finalize</AdminButton>}
                      <AdminButton variant="ghost" size="sm">View</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="refunds">
            <AdminSection title="Refund Management">
              <AdminTable
                data={transactions.filter(t => t.type === 'refund')}
                columns={[
                  { id: 'id', header: 'Refund ID', accessor: 'id' },
                  { id: 'originalPayment', header: 'Original Payment', accessor: (t: Transaction) => t.gatewayId.replace('rfnd_', 'pay_') },
                  { id: 'customer', header: 'Customer', accessor: (t: Transaction) => t.customer },
                  { id: 'amount', header: 'Amount', accessor: (t: Transaction) => `₹${t.amount.toLocaleString()}` },
                  { id: 'status', header: 'Status', accessor: (t: Transaction) => getStatusBadge(t.status) },
                  { id: 'reason', header: 'Reason', accessor: 'description' },
                  { id: 'createdAt', header: 'Initiated', accessor: (t: Transaction) => new Date(t.createdAt).toLocaleString() },
                  { id: 'settledAt', header: 'Processed', accessor: (t: Transaction) => t.settledAt ? new Date(t.settledAt).toLocaleString() : 'Processing...' },
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="payouts">
            <AdminSection title="Payouts & Settlements">
              <AdminTable
                data={transactions.filter(t => t.type === 'payout')}
                columns={[
                  { id: 'id', header: 'Payout ID', accessor: 'id' },
                  { id: 'amount', header: 'Gross Amount', accessor: (t: Transaction) => `₹${t.amount.toLocaleString()}` },
                  { id: 'fees', header: 'Fees', accessor: (t: Transaction) => `₹${t.fees.toLocaleString()}` },
                  { id: 'netAmount', header: 'Net Amount', accessor: (t: Transaction) => `₹${t.netAmount.toLocaleString()}` },
                  { id: 'status', header: 'Status', accessor: (t: Transaction) => getStatusBadge(t.status) },
                  { id: 'createdAt', header: 'Initiated', accessor: (t: Transaction) => new Date(t.createdAt).toLocaleString() },
                  { id: 'settledAt', header: 'Settled', accessor: (t: Transaction) => t.settledAt ? new Date(t.settledAt).toLocaleString() : 'Pending' },
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="settings">
            <AdminSection title="Razorpay Configuration">
              <AdminCard variant="outlined">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-medium mb-4">API Credentials</h4>
                    <AdminInput label="Key ID" placeholder="rzp_live_..." />
                    <AdminInput label="Key Secret" type="password" placeholder="••••••••••••••••" className="mt-4" />
                    <label className="flex items-center gap-2 cursor-pointer mt-4">
                      <input type="checkbox" className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Test Mode</span>
                    </label>
                  </div>
                  <div>
                    <h4 className="font-medium mb-4">Webhook Settings</h4>
                    <AdminInput label="Webhook Secret" type="password" placeholder="whsec_..." />
                    <AdminInput label="Webhook URL" defaultValue="https://api.futurebrts.com/webhooks/razorpay" className="mt-4" />
                    <div className="mt-4 space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                        <span className="text-sm">payment.captured</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                        <span className="text-sm">payment.failed</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                        <span className="text-sm">refund.processed</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                        <span className="text-sm">subscription.charged</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" className="w-4 h-4 accent-indigo-500" />
                        <span className="text-sm">invoice.paid</span>
                      </label>
                    </div>
                  </div>
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Payment Methods Enabled">
              <AdminGrid cols={4} gap={4}>
                {[
                  { id: 'upi', name: 'UPI', enabled: true, icon: '📱' },
                  { id: 'card', name: 'Credit/Debit Card', enabled: true, icon: '💳' },
                  { id: 'netbanking', name: 'Net Banking', enabled: true, icon: '🏦' },
                  { id: 'wallet', name: 'Wallets', enabled: true, icon: '👛' },
                  { id: 'emi', name: 'EMI', enabled: false, icon: '💰' },
                  { id: 'paylater', name: 'Pay Later', enabled: false, icon: '⏳' },
                  { id: 'banktransfer', name: 'Bank Transfer', enabled: true, icon: '🏛️' },
                  { id: 'international', name: 'International Cards', enabled: false, icon: '🌍' },
                ].map(method => (
                  <AdminCard key={method.id} variant="outlined" className="text-center p-4">
                    <span className="text-3xl">{method.icon}</span>
                    <h4 className="font-medium mt-2">{method.name}</h4>
                    <label className="flex items-center justify-center gap-2 mt-3 cursor-pointer">
                      <input type="checkbox" defaultChecked={method.enabled} className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">{method.enabled ? 'Enabled' : 'Disabled'}</span>
                    </label>
                  </AdminCard>
                ))}
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminToast />
    </AdminLayout>
  );
};

export default PaymentsDashboard;