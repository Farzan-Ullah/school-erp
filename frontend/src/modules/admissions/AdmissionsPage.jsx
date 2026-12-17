import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, UserCheck } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, Input, Label, Modal } from '../../components/common/ui.jsx';

export function AdmissionsPage() {
  const [enqModal, setEnqModal] = useState(false);
  const [convertEnq, setConvertEnq] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: enquiriesResp } = useQuery({
    queryKey: ['admission-enquiries'],
    queryFn: async () => (await apiClient.get('/admissions/enquiries')).data
  });
  const { data: sessions } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });
  const { data: classes } = useQuery({
    queryKey: ['school-classes'],
    queryFn: async () => (await apiClient.get('/classes')).data.data
  });
  const { data: sections } = useQuery({
    queryKey: ['school-sections'],
    queryFn: async () => (await apiClient.get('/sections')).data.data
  });

  const enqForm = useForm({ defaultValues: { source: 'walk_in', gender: 'male' } });
  const convForm = useForm();

  async function onCreateEnquiry(values) {
    try {
      await apiClient.post('/admissions/enquiries', values);
      queryClient.invalidateQueries({ queryKey: ['admission-enquiries'] });
      toast.success('Enquiry created');
      enqForm.reset({ source: 'walk_in', gender: 'male' });
      setEnqModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onConvert(values) {
    if (!convertEnq) return;
    try {
      await apiClient.post(`/admissions/enquiries/${convertEnq._id}/convert`, values);
      queryClient.invalidateQueries({ queryKey: ['admission-enquiries'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['school-dashboard-overview'] });
      toast.success('Enquiry converted to Student record');
      convForm.reset();
      setConvertEnq(null);
    } catch (err) {
      toast.error('Conversion failed', getErrorMessage(err));
    }
  }

  const enquiries = enquiriesResp?.data || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Admission Enquiries</h1>
          <p className="text-xs text-muted-foreground">Track enquiries, follow-ups, and convert confirmed admissions to students.</p>
        </div>
        <Button onClick={() => setEnqModal(true)}><Plus className="h-4 w-4" />New Enquiry</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Enquiry No</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Parent / Phone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {enquiries.map((e) => (
                <tr key={e._id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{e.enquiryNumber}</td>
                  <td className="px-4 py-2.5 font-medium">{e.studentName}</td>
                  <td className="px-4 py-2.5 text-xs">{e.interestedClassId?.name}</td>
                  <td className="px-4 py-2.5 text-xs">{e.parentName} · {e.phone}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant={e.status === 'converted' ? 'success' : 'default'}>{e.status}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {e.status !== 'converted' && (
                      <Button size="sm" variant="outline" onClick={() => setConvertEnq(e)}>
                        <UserCheck className="h-3.5 w-3.5" /> Convert
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={enqModal} onClose={() => setEnqModal(false)} title="New Admission Enquiry">
        <form onSubmit={enqForm.handleSubmit(onCreateEnquiry)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Student Name</Label><Input {...enqForm.register('studentName', { required: true })} /></div>
            <div><Label>Parent Name</Label><Input {...enqForm.register('parentName', { required: true })} /></div>
            <div><Label>Phone</Label><Input {...enqForm.register('phone', { required: true })} /></div>
            <div><Label>Email</Label><Input type="email" {...enqForm.register('email')} /></div>
            <div>
              <Label>Session</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...enqForm.register('academicSessionId', { required: true })}>
                {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Interested Class</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...enqForm.register('interestedClassId', { required: true })}>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end"><Button type="submit">Save Enquiry</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(convertEnq)} onClose={() => setConvertEnq(null)} title={`Enroll ${convertEnq?.studentName || ''}`}>
        <form onSubmit={convForm.handleSubmit(onConvert)} className="space-y-3">
          <div><Label>Admission Number</Label><Input {...convForm.register('admissionNumber', { required: true })} placeholder="ADM-2026-100" /></div>
          <div>
            <Label>Assign Section ({convertEnq?.interestedClassId?.name})</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...convForm.register('sectionId', { required: true })}>
              <option value="">Select section</option>
              {(sections || [])
                .filter((s) => s.classId?._id === convertEnq?.interestedClassId?._id)
                .map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <div><Label>Roll Number (optional)</Label><Input type="number" {...convForm.register('rollNumber')} /></div>
          <div className="flex justify-end"><Button type="submit">Convert to Student</Button></div>
        </form>
      </Modal>
    </div>
  );
}
