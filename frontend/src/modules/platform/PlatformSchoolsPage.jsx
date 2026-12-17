import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Plus, Search, Ban, CheckCircle } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, Skeleton } from '../../components/common/ui.jsx';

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
  const queryClient = useQueryClient();
  const toast = useToast();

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
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Limits</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {tenants.map((t) => (
                    <tr key={t._id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <p className="font-medium">{t.name}</p>
                        <p className="text-xs text-muted-foreground">{t.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{t.subdomain}</td>
                      <td className="px-4 py-3 text-xs">
                        {t.currentSubscriptionId?.planId?.name || '—'}
                      </td>
                      <td className="px-4 py-3">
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
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {t.limitsSnapshot?.maxStudents} students · {t.limitsSnapshot?.maxStaff} staff
                      </td>
                      <td className="px-4 py-3 text-right">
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
                      </td>
                    </tr>
                  ))}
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
    </div>
  );
}
