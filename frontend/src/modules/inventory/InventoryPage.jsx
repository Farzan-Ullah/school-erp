import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { AlertTriangle, Package, Plus, ArrowLeftRight, Sparkles } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, Input, KpiCard, Label, Modal } from '../../components/common/ui.jsx';

export function InventoryPage() {
  const [tab, setTab] = useState('items');
  const [catModal, setCatModal] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [txModal, setTxModal] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: summary } = useQuery({
    queryKey: ['inventory-summary'],
    queryFn: async () => (await apiClient.get('/inventory/stock-summary')).data.data
  });
  const { data: itemsResp } = useQuery({
    queryKey: ['inventory-items'],
    queryFn: async () => (await apiClient.get('/inventory/items', { params: { limit: 100 } })).data
  });
  const { data: categories } = useQuery({
    queryKey: ['inventory-categories'],
    queryFn: async () => (await apiClient.get('/inventory/categories')).data.data
  });
  const { data: lowStock } = useQuery({
    queryKey: ['inventory-low-stock'],
    queryFn: async () => (await apiClient.get('/inventory/low-stock')).data.data
  });
  const { data: transactions } = useQuery({
    queryKey: ['inventory-transactions'],
    queryFn: async () => (await apiClient.get('/inventory/transactions')).data.data,
    enabled: tab === 'transactions'
  });

  const catForm = useForm();
  const itemForm = useForm({ defaultValues: { unit: 'pcs', currentStock: 0, minStockLevel: 5 } });
  const txForm = useForm({ defaultValues: { transactionType: 'stock_in' } });

  const seedCategoriesMutation = useMutation({
    mutationFn: async () => apiClient.post('/inventory/categories/seed-defaults'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['inventory-categories'] });
      toast.success('Inventory categories seeded', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  async function onCreateCategory(values) {
    try {
      await apiClient.post('/inventory/categories', values);
      queryClient.invalidateQueries({ queryKey: ['inventory-categories'] });
      toast.success('Category added');
      catForm.reset();
      setCatModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onCreateItem(values) {
    try {
      await apiClient.post('/inventory/items', values);
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-summary'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-low-stock'] });
      toast.success('Inventory item created');
      itemForm.reset({ unit: 'pcs', currentStock: 0, minStockLevel: 5 });
      setItemModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onRecordTx(values) {
    try {
      await apiClient.post('/inventory/transactions', values);
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-summary'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['school-dashboard-overview'] });
      toast.success('Stock updated');
      txForm.reset({ transactionType: 'stock_in' });
      setTxModal(false);
    } catch (err) {
      toast.error('Transaction failed', getErrorMessage(err));
    }
  }

  const items = itemsResp?.data || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Inventory Management</h1>
          <p className="text-xs text-muted-foreground">Track books, uniforms, stationery, stock movements, and low-stock alerts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => seedCategoriesMutation.mutate()} loading={seedCategoriesMutation.isPending}>
            <Sparkles className="h-4 w-4" />Seed Categories
          </Button>
          <Button variant="outline" onClick={() => setCatModal(true)}><Plus className="h-4 w-4" />Category</Button>
          <Button variant="outline" onClick={() => setTxModal(true)}><ArrowLeftRight className="h-4 w-4" />Stock Movement</Button>
          <Button onClick={() => setItemModal(true)}><Plus className="h-4 w-4" />Add Item</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <KpiCard title="Total Items" value={summary?.totalItems ?? 0} icon={Package} />
        <KpiCard title="Total Units" value={summary?.totalUnits ?? 0} icon={Package} />
        <KpiCard title="Stock Valuation" value={`INR ${summary?.totalValuation ?? 0}`} icon={Package} />
        <KpiCard title="Low-Stock Alerts" value={summary?.lowStockCount ?? 0} icon={AlertTriangle} />
      </div>

      <div className="flex gap-2 border-b pb-2">
        <Button size="sm" variant={tab === 'items' ? 'default' : 'ghost'} onClick={() => setTab('items')}>Items ({items.length})</Button>
        <Button size="sm" variant={tab === 'low-stock' ? 'default' : 'ghost'} onClick={() => setTab('low-stock')}>
          Low Stock ({lowStock?.length || 0})
        </Button>
        <Button size="sm" variant={tab === 'transactions' ? 'default' : 'ghost'} onClick={() => setTab('transactions')}>
          Transactions
        </Button>
      </div>

      {(tab === 'items' || tab === 'low-stock') && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Current Stock</th>
                  <th className="px-4 py-3">Min Level</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(tab === 'low-stock' ? lowStock || [] : items).map((it) => {
                  const isLow = it.currentStock <= it.minStockLevel;
                  return (
                    <tr key={it._id}>
                      <td className="px-4 py-2.5 font-mono text-xs">{it.sku}</td>
                      <td className="px-4 py-2.5 font-medium">{it.name}</td>
                      <td className="px-4 py-2.5 text-xs">{it.categoryId?.name}</td>
                      <td className="px-4 py-2.5 text-xs font-semibold">{it.currentStock} {it.unit}</td>
                      <td className="px-4 py-2.5 text-xs">{it.minStockLevel}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={isLow ? 'destructive' : 'success'}>{isLow ? 'Low Stock' : 'In Stock'}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'transactions' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Delta</th>
                  <th className="px-4 py-3">New Stock</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(transactions || []).map((tx) => (
                  <tr key={tx._id}>
                    <td className="px-4 py-2.5 text-xs">{new Date(tx.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-xs font-medium">{tx.itemId?.name}</td>
                    <td className="px-4 py-2.5"><Badge>{tx.transactionType}</Badge></td>
                    <td className="px-4 py-2.5 text-xs font-semibold">{tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}</td>
                    <td className="px-4 py-2.5 text-xs">{tx.newStock}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{tx.issuedTo || tx.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal open={catModal} onClose={() => setCatModal(false)} title="Create Inventory Category">
        <form onSubmit={catForm.handleSubmit(onCreateCategory)} className="space-y-3">
          <div><Label>Name</Label><Input {...catForm.register('name', { required: true })} placeholder="Stationery" /></div>
          <div><Label>Code</Label><Input {...catForm.register('code', { required: true })} placeholder="STAT" /></div>
          <div className="flex justify-end"><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={itemModal} onClose={() => setItemModal(false)} title="Register Inventory Item">
        <form onSubmit={itemForm.handleSubmit(onCreateItem)} className="space-y-3">
          <div>
            <Label>Category</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...itemForm.register('categoryId', { required: true })}>
              <option value="">Select</option>
              {(categories || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Name</Label><Input {...itemForm.register('name', { required: true })} /></div>
            <div><Label>SKU</Label><Input {...itemForm.register('sku', { required: true })} /></div>
            <div><Label>Opening Stock</Label><Input type="number" {...itemForm.register('currentStock')} /></div>
            <div><Label>Min Stock Alert</Label><Input type="number" {...itemForm.register('minStockLevel')} /></div>
            <div><Label>Unit Cost</Label><Input type="number" {...itemForm.register('unitCost')} /></div>
            <div>
              <Label>Unit</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...itemForm.register('unit')}>
                <option value="pcs">pcs</option>
                <option value="box">box</option>
                <option value="pack">pack</option>
                <option value="set">set</option>
                <option value="kg">kg</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end"><Button type="submit">Create Item</Button></div>
        </form>
      </Modal>

      <Modal open={txModal} onClose={() => setTxModal(false)} title="Record Stock Movement">
        <form onSubmit={txForm.handleSubmit(onRecordTx)} className="space-y-3">
          <div>
            <Label>Item</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...txForm.register('itemId', { required: true })}>
              <option value="">Select</option>
              {items.map((i) => <option key={i._id} value={i._id}>{i.name} ({i.currentStock} {i.unit})</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Transaction Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...txForm.register('transactionType')}>
                <option value="stock_in">Stock In</option>
                <option value="stock_out">Stock Out (Issue)</option>
                <option value="adjustment">Set Exact Stock</option>
              </select>
            </div>
            <div><Label>Quantity</Label><Input type="number" {...txForm.register('quantity', { required: true })} /></div>
          </div>
          <div><Label>Issued To / Remarks</Label><Input {...txForm.register('issuedTo')} /></div>
          <div className="flex justify-end"><Button type="submit">Submit</Button></div>
        </form>
      </Modal>
    </div>
  );
}
