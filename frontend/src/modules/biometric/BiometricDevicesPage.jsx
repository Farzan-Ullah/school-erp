import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Cpu, Plus, RefreshCw, Activity } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, Skeleton } from '../../components/common/ui.jsx';

export function BiometricDevicesPage() {
  const [tab, setTab] = useState('devices');
  const [modalOpen, setModalOpen] = useState(false);
  const [createdSecret, setCreatedSecret] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: devices, isLoading } = useQuery({
    queryKey: ['biometric-devices'],
    queryFn: async () => (await apiClient.get('/biometric/devices')).data.data
  });

  const { data: eventsResp } = useQuery({
    queryKey: ['biometric-events'],
    queryFn: async () => (await apiClient.get('/biometric/events')).data.data,
    enabled: tab === 'events'
  });

  const { data: syncJobs } = useQuery({
    queryKey: ['biometric-sync-jobs'],
    queryFn: async () => (await apiClient.get('/biometric/sync-jobs')).data.data,
    enabled: tab === 'jobs'
  });

  const form = useForm({
    defaultValues: { manufacturer: 'zkteco', port: 4370, connectionMode: 'local_agent', timezone: 'Asia/Kolkata' }
  });

  const testMutation = useMutation({
    mutationFn: async (id) => apiClient.post(`/biometric/devices/${id}/test-connection`),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['biometric-devices'] });
      toast.success('Adapter check complete', res.data.message);
    },
    onError: (err) => toast.error('Connection test failed', getErrorMessage(err))
  });

  const syncMutation = useMutation({
    mutationFn: async (id) => apiClient.post(`/biometric/devices/${id}/sync`),
    onSuccess: () => {
      [
        'biometric-devices',
        'biometric-sync-jobs',
        'staff-attendance',
        'staff-attendance-month-preview',
        'employee-salaries',
        'accounts-overview',
        'employee-profile'
      ].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      toast.success('Device sync finished & payroll attendance updated');
    },
    onError: (err) => toast.error('Sync failed', getErrorMessage(err))
  });

  async function onCreateDevice(values) {
    try {
      const res = await apiClient.post('/biometric/devices', {
        ...values,
        port: Number(values.port)
      });
      setCreatedSecret(res.data.data);
      queryClient.invalidateQueries({ queryKey: ['biometric-devices'] });
      toast.success('Device registered');
      form.reset({ manufacturer: 'zkteco', port: 4370, connectionMode: 'local_agent', timezone: 'Asia/Kolkata' });
      setModalOpen(false);
    } catch (err) {
      toast.error('Registration failed', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Biometric Devices & Sync</h1>
          <p className="text-xs text-muted-foreground">
            Multi-brand adapter registry (ZKTeco, Realtime, eSSL, Generic Push) & local LAN sync agent logs.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Register Device
        </Button>
      </div>

      {createdSecret && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="space-y-1 p-4 text-xs">
            <p className="font-semibold">Save Local Sync Agent Credentials (shown once):</p>
            <p>Device ID: <code className="rounded bg-muted px-1">{createdSecret.device._id}</code></p>
            <p>API Secret: <code className="rounded bg-muted px-1">{createdSecret.apiSecret}</code></p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2 border-b pb-2">
        <Button size="sm" variant={tab === 'devices' ? 'default' : 'ghost'} onClick={() => setTab('devices')}>
          Devices ({devices?.length || 0})
        </Button>
        <Button size="sm" variant={tab === 'events' ? 'default' : 'ghost'} onClick={() => setTab('events')}>
          Punch Events
        </Button>
        <Button size="sm" variant={tab === 'jobs' ? 'default' : 'ghost'} onClick={() => setTab('jobs')}>
          Sync History
        </Button>
      </div>

      {tab === 'devices' && (
        isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : !(devices || []).length ? (
          <EmptyState
            icon={Cpu}
            title="No biometric devices registered"
            description="Register a ZKTeco, Realtime, eSSL, or Generic Push device to connect your local sync agent."
            action={<Button size="sm" onClick={() => setModalOpen(true)}>Register Device</Button>}
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Device</th>
                      <th className="px-4 py-3">Brand / Mode</th>
                      <th className="px-4 py-3">LAN Address</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {devices.map((d) => (
                      <tr key={d._id}>
                        <td className="px-4 py-3 font-medium">
                          {d.name}
                          <p className="font-mono text-xs text-muted-foreground">{d.serialNumber}</p>
                        </td>
                        <td className="px-4 py-3 text-xs uppercase">
                          {d.manufacturer} · {d.connectionMode}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {d.ipAddress ? `${d.ipAddress}:${d.port}` : 'Push'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={d.connectionStatus === 'online' ? 'success' : d.connectionStatus === 'error' ? 'destructive' : 'secondary'}>
                            {d.connectionStatus}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <Button size="sm" variant="outline" onClick={() => testMutation.mutate(d._id)}>
                            <Activity className="h-3.5 w-3.5" />
                            Test
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => syncMutation.mutate(d._id)}>
                            <RefreshCw className="h-3.5 w-3.5" />
                            Sync
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )
      )}

      {tab === 'events' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Punch Time</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Device</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(eventsResp || []).map((ev) => (
                  <tr key={ev._id}>
                    <td className="px-4 py-2.5 text-xs">{new Date(ev.punchTime).toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{ev.biometricCode}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {ev.employeeId ? `${ev.employeeId.firstName} ${ev.employeeId.lastName}` : 'Unmapped'}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{ev.deviceId?.name}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={ev.processedStatus === 'processed' ? 'success' : 'warning'}>
                        {ev.processedStatus}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'jobs' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Device</th>
                  <th className="px-4 py-3">Trigger</th>
                  <th className="px-4 py-3">Fetched / Inserted / Dup / Unmapped</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(syncJobs || []).map((j) => (
                  <tr key={j._id}>
                    <td className="px-4 py-2.5 text-xs">{new Date(j.startedAt).toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-xs">{j.deviceId?.name}</td>
                    <td className="px-4 py-2.5 text-xs capitalize">{j.triggerType}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {j.fetchedCount} / {j.insertedCount} / {j.duplicateCount} / {j.unmappedCount}
                    </td>
                    <td className="px-4 py-2.5"><Badge>{j.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Biometric Device">
        <form onSubmit={form.handleSubmit(onCreateDevice)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Device Name</Label><Input {...form.register('name', { required: true })} placeholder="Main Gate ZKTeco" /></div>
            <div>
              <Label>Manufacturer</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('manufacturer')}>
                <option value="zkteco">ZKTeco</option>
                <option value="realtime">Realtime</option>
                <option value="essl">eSSL</option>
                <option value="generic_push">Generic Push</option>
              </select>
            </div>
            <div><Label>Serial Number</Label><Input {...form.register('serialNumber', { required: true })} placeholder="ZK-2026-01" /></div>
            <div><Label>Model</Label><Input {...form.register('model')} placeholder="K40" /></div>
            <div><Label>LAN IP Address</Label><Input {...form.register('ipAddress')} placeholder="192.168.1.201" /></div>
            <div><Label>Port</Label><Input type="number" {...form.register('port')} /></div>
            <div>
              <Label>Connection Mode</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('connectionMode')}>
                <option value="local_agent">Local LAN Sync Agent</option>
                <option value="tcp">Direct TCP/IP</option>
                <option value="rest">REST API</option>
                <option value="push">Device Push</option>
              </select>
            </div>
            <div><Label>Timezone</Label><Input {...form.register('timezone')} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={form.formState.isSubmitting}>Register</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
