import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { BookMarked, Megaphone, Plus } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, Input, Label, Modal } from '../../components/common/ui.jsx';

export function HomeworkAndNoticesPage() {
  const [tab, setTab] = useState('homework');
  const [hwModal, setHwModal] = useState(false);
  const [noticeModal, setNoticeModal] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: homeworkResp } = useQuery({
    queryKey: ['school-homework'],
    queryFn: async () => (await apiClient.get('/homework')).data
  });
  const { data: noticesResp } = useQuery({
    queryKey: ['school-announcements'],
    queryFn: async () => (await apiClient.get('/announcements')).data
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
  const { data: subjects } = useQuery({
    queryKey: ['school-subjects'],
    queryFn: async () => (await apiClient.get('/subjects')).data.data
  });

  const hwForm = useForm();
  const noticeForm = useForm({ defaultValues: { category: 'general', audience: 'all' } });
  const selectedClassId = hwForm.watch('classId');

  async function onCreateHomework(values) {
    try {
      await apiClient.post('/homework', values);
      queryClient.invalidateQueries({ queryKey: ['school-homework'] });
      toast.success('Homework published');
      hwForm.reset();
      setHwModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onCreateNotice(values) {
    try {
      await apiClient.post('/announcements', values);
      queryClient.invalidateQueries({ queryKey: ['school-announcements'] });
      toast.success('Announcement published');
      noticeForm.reset({ category: 'general', audience: 'all' });
      setNoticeModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Homework & Announcements</h1>
          <p className="text-xs text-muted-foreground">Publish class assignments and school notices for parents and teachers.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setNoticeModal(true)}><Megaphone className="h-4 w-4" />New Notice</Button>
          <Button onClick={() => setHwModal(true)}><Plus className="h-4 w-4" />Assign Homework</Button>
        </div>
      </div>

      <div className="flex gap-2 border-b pb-2">
        <Button size="sm" variant={tab === 'homework' ? 'default' : 'ghost'} onClick={() => setTab('homework')}>
          <BookMarked className="mr-1.5 h-3.5 w-3.5" /> Homework ({homeworkResp?.data?.length || 0})
        </Button>
        <Button size="sm" variant={tab === 'notices' ? 'default' : 'ghost'} onClick={() => setTab('notices')}>
          <Megaphone className="mr-1.5 h-3.5 w-3.5" /> Announcements ({noticesResp?.data?.length || 0})
        </Button>
      </div>

      {tab === 'homework' && (
        <div className="grid gap-3">
          {(homeworkResp?.data || []).map((hw) => (
            <Card key={hw._id}>
              <CardContent className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{hw.title}</p>
                  <div className="flex gap-1.5">
                    <Badge variant="secondary">{hw.classId?.name} - {hw.sectionId?.name}</Badge>
                    <Badge>{hw.subjectId?.name}</Badge>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{hw.description}</p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Due: {new Date(hw.dueDate).toLocaleDateString()}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === 'notices' && (
        <div className="grid gap-3">
          {(noticesResp?.data || []).map((n) => (
            <Card key={n._id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{n.title}</p>
                  <div className="flex gap-1.5">
                    <Badge variant="secondary">{n.category}</Badge>
                    <Badge>{n.audience}</Badge>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{n.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={hwModal} onClose={() => setHwModal(false)} title="Assign Homework">
        <form onSubmit={hwForm.handleSubmit(onCreateHomework)} className="space-y-3">
          <div><Label>Title</Label><Input {...hwForm.register('title', { required: true })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Session</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...hwForm.register('academicSessionId', { required: true })}>
                {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Subject</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...hwForm.register('subjectId', { required: true })}>
                {(subjects || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Class</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...hwForm.register('classId', { required: true })}>
                <option value="">Select</option>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Section</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...hwForm.register('sectionId', { required: true })}>
                <option value="">Select</option>
                {(sections || []).filter((s) => !selectedClassId || s.classId?._id === selectedClassId).map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div><Label>Due Date</Label><Input type="date" {...hwForm.register('dueDate', { required: true })} /></div>
          <div><Label>Instructions</Label><Input {...hwForm.register('description', { required: true })} /></div>
          <div className="flex justify-end"><Button type="submit">Publish Homework</Button></div>
        </form>
      </Modal>

      <Modal open={noticeModal} onClose={() => setNoticeModal(false)} title="Publish Announcement">
        <form onSubmit={noticeForm.handleSubmit(onCreateNotice)} className="space-y-3">
          <div><Label>Title</Label><Input {...noticeForm.register('title', { required: true })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...noticeForm.register('category')}>
                <option value="general">General</option>
                <option value="holiday">Holiday</option>
                <option value="event">Event</option>
                <option value="exam">Exam</option>
                <option value="fee">Fee</option>
              </select>
            </div>
            <div>
              <Label>Audience</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...noticeForm.register('audience')}>
                <option value="all">All</option>
                <option value="parents">Parents</option>
                <option value="teachers">Teachers</option>
              </select>
            </div>
          </div>
          <div><Label>Message</Label><Input {...noticeForm.register('body', { required: true })} /></div>
          <div className="flex justify-end"><Button type="submit">Publish Notice</Button></div>
        </form>
      </Modal>
    </div>
  );
}
