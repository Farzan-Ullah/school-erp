import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, Input, Label, Modal } from '../../components/common/ui.jsx';

export function TransportPage() {
  const [tab, setTab] = useState('routes');
  const [modalType, setModalType] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: vehicles } = useQuery({
    queryKey: ['transport-vehicles'],
    queryFn: async () => (await apiClient.get('/transport/vehicles')).data.data
  });
  const { data: drivers } = useQuery({
    queryKey: ['transport-drivers'],
    queryFn: async () => (await apiClient.get('/transport/drivers')).data.data
  });
  const { data: routes } = useQuery({
    queryKey: ['transport-routes'],
    queryFn: async () => (await apiClient.get('/transport/routes')).data.data
  });
  const { data: stops } = useQuery({
    queryKey: ['transport-stops'],
    queryFn: async () => (await apiClient.get('/transport/stops')).data.data
  });
  const { data: assignments } = useQuery({
    queryKey: ['transport-assignments'],
    queryFn: async () => (await apiClient.get('/transport/assignments')).data.data
  });
  const { data: sessions } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });
  const { data: studentsResp } = useQuery({
    queryKey: ['students-transport'],
    queryFn: async () => (await apiClient.get('/students', { params: { limit: 200 } })).data
  });

  const form = useForm();
  const selectedRouteId = form.watch('routeId');

  async function onSubmit(values) {
    try {
      if (modalType === 'vehicle') {
        await apiClient.post('/transport/vehicles', values);
        queryClient.invalidateQueries({ queryKey: ['transport-vehicles'] });
      } else if (modalType === 'driver') {
        await apiClient.post('/transport/drivers', values);
        queryClient.invalidateQueries({ queryKey: ['transport-drivers'] });
      } else if (modalType === 'route') {
        await apiClient.post('/transport/routes', values);
        queryClient.invalidateQueries({ queryKey: ['transport-routes'] });
      } else if (modalType === 'stop') {
        await apiClient.post('/transport/stops', values);
        queryClient.invalidateQueries({ queryKey: ['transport-stops'] });
      } else if (modalType === 'assignment') {
        await apiClient.post('/transport/assignments', values);
        queryClient.invalidateQueries({ queryKey: ['transport-assignments'] });
      }
      queryClient.invalidateQueries({ queryKey: ['school-dashboard-overview'] });
      toast.success('Saved successfully');
      form.reset();
      setModalType(null);
    } catch (err) {
      toast.error('Failed to save', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Transport Management</h1>
          <p className="text-xs text-muted-foreground">Vehicles, drivers, routes, stops, and student transport allocations.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { form.reset(); setModalType('vehicle'); }}><Plus className="h-4 w-4" />Vehicle</Button>
          <Button variant="outline" onClick={() => { form.reset(); setModalType('driver'); }}><Plus className="h-4 w-4" />Driver</Button>
          <Button variant="outline" onClick={() => { form.reset(); setModalType('route'); }}><Plus className="h-4 w-4" />Route</Button>
          <Button variant="outline" onClick={() => { form.reset(); setModalType('stop'); }}><Plus className="h-4 w-4" />Stop</Button>
          <Button onClick={() => { form.reset(); setModalType('assignment'); }}><Plus className="h-4 w-4" />Assign Student</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {['routes', 'vehicles', 'drivers', 'stops', 'assignments'].map((t) => (
          <Button key={t} size="sm" variant={tab === t ? 'default' : 'ghost'} onClick={() => setTab(t)} className="capitalize">
            {t}
          </Button>
        ))}
      </div>

      {tab === 'routes' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Route Name</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Driver</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(routes || []).map((r) => (
                  <tr key={r._id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.routeCode}</td>
                    <td className="px-4 py-2.5 font-medium">{r.name}</td>
                    <td className="px-4 py-2.5 text-xs">{r.vehicleId?.registrationNumber || '—'} ({r.vehicleId?.seatingCapacity || 0} seats)</td>
                    <td className="px-4 py-2.5 text-xs">{r.driverId?.name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'vehicles' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Reg No</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(vehicles || []).map((v) => (
                  <tr key={v._id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-medium">{v.registrationNumber}</td>
                    <td className="px-4 py-2.5 text-xs capitalize">{v.vehicleType}</td>
                    <td className="px-4 py-2.5 text-xs">{v.seatingCapacity}</td>
                    <td className="px-4 py-2.5"><Badge>{v.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'drivers' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">License No</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(drivers || []).map((d) => (
                  <tr key={d._id}>
                    <td className="px-4 py-2.5 font-medium">{d.name}</td>
                    <td className="px-4 py-2.5 text-xs">{d.phone}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{d.licenseNumber}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'stops' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Stop</th>
                  <th className="px-4 py-3">Pickup / Drop</th>
                  <th className="px-4 py-3">Monthly Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(stops || []).map((s) => (
                  <tr key={s._id}>
                    <td className="px-4 py-2.5 text-xs">{s.routeId?.name}</td>
                    <td className="px-4 py-2.5 text-xs">{s.stopOrder}</td>
                    <td className="px-4 py-2.5 font-medium">{s.stopName}</td>
                    <td className="px-4 py-2.5 text-xs">{s.pickupTime} / {s.dropTime}</td>
                    <td className="px-4 py-2.5 text-xs">INR {s.monthlyFee}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'assignments' && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Stop</th>
                  <th className="px-4 py-3">Timing</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(assignments || []).map((a) => (
                  <tr key={a._id}>
                    <td className="px-4 py-2.5 font-medium">{a.studentId?.firstName} {a.studentId?.lastName} ({a.studentId?.admissionNumber})</td>
                    <td className="px-4 py-2.5 text-xs">{a.routeId?.name}</td>
                    <td className="px-4 py-2.5 text-xs">{a.stopId?.stopName}</td>
                    <td className="px-4 py-2.5 text-xs">{a.stopId?.pickupTime} – {a.stopId?.dropTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal open={Boolean(modalType)} onClose={() => setModalType(null)} title={`Add ${modalType || ''}`}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          {modalType === 'vehicle' && (
            <>
              <div><Label>Registration Number</Label><Input {...form.register('registrationNumber', { required: true })} placeholder="MH12AB1234" /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Type</Label>
                  <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('vehicleType')}>
                    <option value="bus">Bus</option>
                    <option value="van">Van</option>
                    <option value="auto">Auto</option>
                  </select>
                </div>
                <div><Label>Capacity</Label><Input type="number" {...form.register('seatingCapacity', { required: true })} defaultValue={30} /></div>
              </div>
            </>
          )}
          {modalType === 'driver' && (
            <>
              <div><Label>Driver Name</Label><Input {...form.register('name', { required: true })} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Phone</Label><Input {...form.register('phone', { required: true })} /></div>
                <div><Label>License No</Label><Input {...form.register('licenseNumber', { required: true })} /></div>
              </div>
            </>
          )}
          {modalType === 'route' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Route Code</Label><Input {...form.register('routeCode', { required: true })} placeholder="R1" /></div>
                <div><Label>Route Name</Label><Input {...form.register('name', { required: true })} placeholder="North Loop" /></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Vehicle</Label>
                  <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('vehicleId')}>
                    <option value="">Select</option>
                    {(vehicles || []).map((v) => <option key={v._id} value={v._id}>{v.registrationNumber}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Driver</Label>
                  <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('driverId')}>
                    <option value="">Select</option>
                    {(drivers || []).map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}
          {modalType === 'stop' && (
            <>
              <div>
                <Label>Route</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('routeId', { required: true })}>
                  <option value="">Select</option>
                  {(routes || []).map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Stop Name</Label><Input {...form.register('stopName', { required: true })} /></div>
                <div><Label>Order</Label><Input type="number" {...form.register('stopOrder', { required: true })} defaultValue={1} /></div>
                <div><Label>Pickup Time</Label><Input {...form.register('pickupTime')} placeholder="07:45" /></div>
                <div><Label>Drop Time</Label><Input {...form.register('dropTime')} placeholder="14:30" /></div>
                <div><Label>Monthly Fee</Label><Input type="number" {...form.register('monthlyFee')} defaultValue={1000} /></div>
              </div>
            </>
          )}
          {modalType === 'assignment' && (
            <>
              <div>
                <Label>Session</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('academicSessionId', { required: true })}>
                  {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <Label>Student</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('studentId', { required: true })}>
                  <option value="">Select</option>
                  {(studentsResp?.data || []).map((s) => <option key={s._id} value={s._id}>{s.admissionNumber} — {s.firstName} {s.lastName}</option>)}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Route</Label>
                  <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('routeId', { required: true })}>
                    <option value="">Select</option>
                    {(routes || []).map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Stop</Label>
                  <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('stopId', { required: true })}>
                    <option value="">Select</option>
                    {(stops || []).filter((st) => !selectedRouteId || st.routeId?._id === selectedRouteId).map((st) => (
                      <option key={st._id} value={st._id}>{st.stopName}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}
          <div className="flex justify-end"><Button type="submit">Save</Button></div>
        </form>
      </Modal>
    </div>
  );
}
