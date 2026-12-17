import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, Skeleton } from '../../components/common/ui.jsx';

export function PlatformSubscriptionsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['platform-subscriptions'],
    queryFn: async () => (await apiClient.get('/platform/subscriptions')).data.data
  });

  const renewMutation = useMutation({
    mutationFn: async (tenantId) => apiClient.post(`/platform/subscriptions/${tenantId}/renew`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['platform-dashboard-stats'] });
      toast.success('Subscription renewed');
    },
    onError: (err) => toast.error('Renewal failed', getErrorMessage(err))
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Subscriptions</h1>
        <p className="text-xs text-muted-foreground">Monitor trials, active billing cycles, and renewals.</p>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">School</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Cycle</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Expires</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data || []).map((sub) => (
                    <tr key={sub._id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{sub.tenantId?.name || '—'}</p>
                        <p className="text-xs text-muted-foreground">{sub.tenantId?.subdomain}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">{sub.planId?.name || '—'}</td>
                      <td className="px-4 py-3 text-xs capitalize">{sub.billingCycle}</td>
                      <td className="px-4 py-3 text-xs">{sub.currency} {sub.amount}</td>
                      <td className="px-4 py-3">
                        <Badge variant={sub.status === 'active' ? 'success' : 'default'}>{sub.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(sub.endDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => renewMutation.mutate(sub.tenantId?._id)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Renew
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function PlatformAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['platform-audit-logs'],
    queryFn: async () => (await apiClient.get('/platform/audit-logs')).data.data
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Platform Audit Logs</h1>
        <p className="text-xs text-muted-foreground">Immutable record of Super Admin and tenant provisioning events.</p>
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Time</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">School</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data || []).map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{log.action}</td>
                      <td className="px-4 py-3 text-xs">{log.actorId?.email || 'Self-Service'}</td>
                      <td className="px-4 py-3 text-xs">{log.tenantId?.name || 'Platform'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
