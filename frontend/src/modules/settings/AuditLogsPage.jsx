import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/apiClient.js';
import { Card, CardContent, Skeleton } from '../../components/common/ui.jsx';

export function AuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['school-audit-logs'],
    queryFn: async () => (await apiClient.get('/audit-logs')).data.data
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">School Audit Logs</h1>
        <p className="text-xs text-muted-foreground">Tenant-isolated activity and security trail.</p>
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
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Module</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data || []).map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{log.module}</td>
                      <td className="px-4 py-3 text-xs">{log.action}</td>
                      <td className="px-4 py-3 text-xs">{log.actorUserId?.email || 'System'}</td>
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
