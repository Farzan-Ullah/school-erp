import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Plus, Search, Ban, CheckCircle, Eye, ExternalLink } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { buildSubdomainUrl } from '../../utils/tenantContext.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, Skeleton } from '../../components/common/ui.jsx';

function formatBytes(bytes = 0) {
  if (!bytes) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

const onboardSchema = z.object({
  schoolName: z.string().min(2),
  subdomain: z.string().min(3).regex(/^[a-z0-9-]+$/),
  schoolEmail: z.string().email(),
  phone: z.string().optional().default(''),
  planCode: z.string().default('standard'),
  adminFirstName: z.string().min(1),
  adminLastName: z.string().optional().default(''),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8)
});

export function PlatformSchoolsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: selectedDetails, isLoading: detailsLoading } = useQuery({
    queryKey: ['platform-tenant-detail', selectedTenantId],
    queryFn: async () => (await apiClient.get(`/platform/tenants/${selectedTenantId}`)).data.data,
    enabled: Boolean(selectedTenantId)
  });

  const { data, isLoading } = useQuery({
    queryKey: ['platform-tenants', search, statusFilter],
    queryFn: async () =>
      (await apiClient.get('/platform/tenants', { params: { search, status: statusFilter || undefined } })).data
  });

  const { data: plans } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => (await apiClient.get('/platform/plans')).data.data
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(onboardSchema),
    defaultValues: { planCode: 'standard' }
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, action }) => apiClient.post(`/platform/tenants/${id}/${action}`, {}),
    onSuccess: (_, { action }) => {
      queryClient.invalidateQueries({ queryKey: ['platform-tenants'] });
      queryClient.invalidateQueries({ queryKey: ['platform-dashboard-stats'] });
      toast.success(`School ${action === 'suspend' ? 'suspended' : 'activated'}`);
    },
    onError: (err) => toast.error('Action failed', getErrorMessage(err))
  });

  async function onCreateSchool(values) {
    try {
      await apiClient.post('/platform/tenants', values);
      queryClient.invalidateQueries({ queryKey: ['platform-tenants'] });
      queryClient.invalidateQueries({ queryKey: ['platform-dashboard-stats'] });
      toast.success('School onboarded', `${values.subdomain}.yourschoolerp.com created.`);
      reset();
      setModalOpen(false);
    } catch (err) {
      toast.error('Failed to onboard school', getErrorMessage(err));
    }
  }

  const tenants = data?.data || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Schools</h1>
          <p className="text-xs text-muted-foreground">Manage tenant subdomains, statuses, and limits.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Onboard School
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name, subdomain, email..."
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : tenants.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No schools found"
          description="Register or onboard a school to start issuing subdomains."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              Onboard First School
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">School</th>
                    <th className="px-4 py-3 font-medium">Subdomain</th>
                    <th className="px-4 py-3 font-medium">Plan &amp; Expiry</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Usage vs Limits</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {tenants.map((t) => {
                    const sub = t.currentSubscriptionId;
                    const endDate = sub?.endDate ? new Date(sub.endDate) : null;
                    const daysLeft = endDate ? Math.ceil((endDate.getTime() - Date.now()) / 86400000) : null;
                    return (
                      <tr key={t._id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <p className="font-medium">{t.name}</p>
                          <p className="text-xs text-muted-foreground">{t.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <a
                            href={buildSubdomainUrl(t.subdomain, '/login')}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                          >
                            {t.subdomain}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium">
                            {sub?.planId?.name || '—'}{' '}
                            {sub?.billingCycle && (
                              <span className="capitalize text-muted-foreground">({sub.billingCycle})</span>
                            )}
                          </p>
                          {endDate && (
                            <p className="text-[11px] text-muted-foreground">
                              Exp: {endDate.toLocaleDateString()} ·{' '}
                              {daysLeft >= 0 ? `${daysLeft}d left` : `Expired ${Math.abs(daysLeft)}d`}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <Badge
                              variant={
                                t.status === 'active'
                                  ? 'success'
                                  : t.status === 'trial'
                                    ? 'default'
                                    : 'destructive'
                              }
                            >
                              {t.status}
                            </Badge>
                            {sub?.status && (
                              <span className="text-[10px] capitalize text-muted-foreground">
                                Sub: {sub.status.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <p>
                            {t.usage?.studentCount ?? 0} / {t.limitsSnapshot?.maxStudents ?? 0} students
                          </p>
                          <p>
                            {t.usage?.staffCount ?? 0} / {t.limitsSnapshot?.maxStaff ?? 0} staff
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedTenantId(t._id)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Track Plan
                            </Button>
                            {t.status === 'suspended' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => statusMutation.mutate({ id: t._id, action: 'activate' })}
                              >
                                <CheckCircle className="h-3.5 w-3.5" />
                                Activate
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => statusMutation.mutate({ id: t._id, action: 'suspend' })}
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Suspend
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Onboard New School"
        description="Provision a tenant, subdomain, trial subscription, and initial School Admin."
      >
        <form onSubmit={handleSubmit(onCreateSchool)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>School Name</Label>
              <Input {...register('schoolName')} placeholder="Green Valley School" />
              {errors.schoolName && <p className="text-xs text-destructive">{errors.schoolName.message}</p>}
            </div>
            <div>
              <Label>Subdomain</Label>
              <Input {...register('subdomain')} placeholder="greenvalley" />
              {errors.subdomain && <p className="text-xs text-destructive">{errors.subdomain.message}</p>}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>School Email</Label>
              <Input type="email" {...register('schoolEmail')} />
            </div>
            <div>
              <Label>Subscription Plan</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...register('planCode')}
              >
                {(plans || []).map((p) => (
                  <option key={p._id} value={p.code}>
                    {p.name} ({p.currency} {p.monthlyPrice}/mo)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t pt-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">School Admin Credentials</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>First Name</Label>
                <Input {...register('adminFirstName')} />
              </div>
              <div>
                <Label>Last Name</Label>
                <Input {...register('adminLastName')} />
              </div>
              <div>
                <Label>Admin Email</Label>
                <Input type="email" {...register('adminEmail')} />
              </div>
              <div>
                <Label>Admin Password</Label>
                <Input type="password" {...register('adminPassword')} />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Provision School
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedTenantId)}
        onClose={() => setSelectedTenantId(null)}
        title={selectedDetails?.tenant?.name || 'School Subscription & Usage'}
        description={
          selectedDetails?.tenant
            ? `${selectedDetails.tenant.subdomain}.yourschoolerp.com · ${selectedDetails.tenant.email}`
            : 'Loading subscription details...'
        }
      >
        {detailsLoading || !selectedDetails ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-4">
              <div>
                <p className="text-muted-foreground">Students</p>
                <p className="mt-0.5 font-semibold">
                  {selectedDetails.usage?.studentCount ?? 0} / {selectedDetails.tenant.limitsSnapshot?.maxStudents ?? 0}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Staff</p>
                <p className="mt-0.5 font-semibold">
                  {selectedDetails.usage?.staffCount ?? 0} / {selectedDetails.tenant.limitsSnapshot?.maxStaff ?? 0}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Portal Users</p>
                <p className="mt-0.5 font-semibold">{selectedDetails.usage?.memberCount ?? 0}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Storage</p>
                <p className="mt-0.5 font-semibold">
                  {formatBytes(selectedDetails.usage?.storageUsedBytes || 0)} /{' '}
                  {formatBytes(selectedDetails.tenant.limitsSnapshot?.maxStorageBytes || 0)}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 font-semibold">Subscription History</p>
              {selectedDetails.subscriptions?.length ? (
                <div className="max-h-40 overflow-y-auto rounded-md border">
                  <table className="w-full text-left">
                    <thead className="border-b bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Plan</th>
                        <th className="px-3 py-2 font-medium">Cycle</th>
                        <th className="px-3 py-2 font-medium">Amount</th>
                        <th className="px-3 py-2 font-medium">Ends</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {selectedDetails.subscriptions.map((s) => (
                        <tr key={s._id}>
                          <td className="px-3 py-2 font-medium">{s.planId?.name || '—'}</td>
                          <td className="px-3 py-2 capitalize">{s.billingCycle}</td>
                          <td className="px-3 py-2">
                            {s.currency} {s.amount}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {new Date(s.endDate).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-2 capitalize">{s.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-muted-foreground">No subscription records yet.</p>
              )}
            </div>

            <div>
              <p className="mb-1.5 font-semibold">Recent SaaS Payments</p>
              {selectedDetails.payments?.length ? (
                <div className="max-h-36 overflow-y-auto rounded-md border">
                  <table className="w-full text-left">
                    <thead className="border-b bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Invoice #</th>
                        <th className="px-3 py-2 font-medium">Date</th>
                        <th className="px-3 py-2 font-medium">Amount</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {selectedDetails.payments.map((p) => (
                        <tr key={p._id}>
                          <td className="px-3 py-2 font-mono">{p.invoiceNumber}</td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {new Date(p.paidAt || p.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-2">
                            {p.currency} {p.amount}
                          </td>
                          <td className="px-3 py-2 capitalize">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-muted-foreground">No SaaS payments recorded for this school yet.</p>
              )}
            </div>

            <div className="flex justify-between pt-2">
              <a
                href={buildSubdomainUrl(selectedDetails.tenant.subdomain, '/login')}
                target="_blank"
                rel="noreferrer"
              >
                <Button type="button" size="sm" variant="outline">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open School Portal
                </Button>
              </a>
              <Button type="button" size="sm" onClick={() => setSelectedTenantId(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
