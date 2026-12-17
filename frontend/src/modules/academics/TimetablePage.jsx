import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Button, Card, CardContent, Input, Label, Modal } from '../../components/common/ui.jsx';

const DAYS = [
  { id: 1, label: 'Monday' },
  { id: 2, label: 'Tuesday' },
  { id: 3, label: 'Wednesday' },
  { id: 4, label: 'Thursday' },
  { id: 5, label: 'Friday' },
  { id: 6, label: 'Saturday' }
];

export function TimetablePage() {
  const permissions = useSelector((s) => s.auth.permissions || []);
  const canCreate = permissions.includes('timetable:create');
  const canUpdate = permissions.includes('timetable:update');
  const canDelete = permissions.includes('timetable:delete');

  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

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
  const { data: periods } = useQuery({
    queryKey: ['school-periods'],
    queryFn: async () => (await apiClient.get('/periods')).data.data
  });
  const { data: subjects } = useQuery({
    queryKey: ['school-subjects'],
    queryFn: async () => (await apiClient.get('/subjects')).data.data
  });
  const { data: teachers } = useQuery({
    queryKey: ['school-teachers'],
    queryFn: async () => (await apiClient.get('/teachers')).data.data
  });

  const { data: slots } = useQuery({
    queryKey: ['timetables', classId, sectionId],
    queryFn: async () =>
      (
        await apiClient.get('/timetables', {
          params: { classId: classId || undefined, sectionId: sectionId || undefined }
        })
      ).data.data
  });

  const form = useForm({ defaultValues: { dayOfWeek: 1 } });
  const modalClassId = form.watch('classId');

  function invalidateTimetable() {
    ['timetables', 'employee-profile', 'employees', 'teachers-assignments'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] })
    );
  }

  const deleteSlot = useMutation({
    mutationFn: async (id) => apiClient.delete(`/timetables/${id}`),
    onSuccess: () => {
      invalidateTimetable();
      toast.success('Slot removed');
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err))
  });

  function openAddModal() {
    const activeSession = (sessions || []).find((s) => s.isCurrent) || sessions?.[0];
    const firstNonBreakPeriod = (periods || []).find((p) => !p.isBreak);
    setEditingSlot(null);
    form.reset({
      academicSessionId: activeSession?._id || '',
      dayOfWeek: 1,
      classId: classId || '',
      sectionId: sectionId || '',
      periodId: firstNonBreakPeriod?._id || '',
      subjectId: subjects?.[0]?._id || '',
      teacherId: teachers?.[0]?._id || '',
      room: ''
    });
    setModalOpen(true);
  }

  function openEditModal(slot) {
    setEditingSlot(slot);
    form.reset({
      academicSessionId: slot.academicSessionId?._id || slot.academicSessionId || '',
      dayOfWeek: slot.dayOfWeek || 1,
      classId: slot.classId?._id || slot.classId || '',
      sectionId: slot.sectionId?._id || slot.sectionId || '',
      periodId: slot.periodId?._id || slot.periodId || '',
      subjectId: slot.subjectId?._id || slot.subjectId || '',
      teacherId: slot.teacherId?._id || slot.teacherId || '',
      room: slot.room || ''
    });
    setModalOpen(true);
  }

  async function onSubmitSlot(values) {
    const payload = {
      ...values,
      classId: values.classId || classId,
      sectionId: values.sectionId || sectionId,
      dayOfWeek: Number(values.dayOfWeek)
    };
    try {
      if (editingSlot) {
        await apiClient.patch(`/timetables/${editingSlot._id}`, payload);
        toast.success('Timetable slot updated & synced to teacher profile');
      } else {
        await apiClient.post('/timetables', payload);
        toast.success('Timetable slot added & reflected in teacher profile');
      }
      invalidateTimetable();
      setEditingSlot(null);
      setModalOpen(false);
    } catch (err) {
      toast.error('Schedule conflict', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Timetable Management</h1>
          <p className="text-xs text-muted-foreground">Conflict-free class, section, and teacher schedules.</p>
        </div>
        {canCreate && (
          <Button onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add Period Slot
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <select
          aria-label="Filter by class"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setSectionId('');
          }}
        >
          <option value="">All Classes</option>
          {(classes || []).map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by section"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
        >
          <option value="">All Sections</option>
          {(sections || [])
            .filter((s) => !classId || s.classId?._id === classId)
            .map((s) => (
              <option key={s._id} value={s._id}>
                {s.classId?.name} - {s.name}
              </option>
            ))}
        </select>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Period</th>
                  {DAYS.map((d) => (
                    <th key={d.id} className="px-4 py-3">
                      {d.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {(periods || []).map((p) => (
                  <tr key={p._id}>
                    <td className="px-4 py-3 font-medium">
                      {p.name}
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {p.startTime}–{p.endTime}
                      </p>
                    </td>
                    {DAYS.map((d) => {
                      if (p.isBreak) {
                        return (
                          <td key={d.id} className="bg-muted/30 px-4 py-3 text-center text-muted-foreground">
                            Break
                          </td>
                        );
                      }
                      const cellSlots = (slots || []).filter(
                        (sl) => sl.periodId?._id === p._id && sl.dayOfWeek === d.id
                      );
                      return (
                        <td key={d.id} className="px-3 py-2 align-top">
                          {cellSlots.map((sl) => (
                            <div
                              key={sl._id}
                              className="mb-1 flex items-start justify-between gap-2 rounded border bg-primary/5 p-1.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold">{sl.subjectId?.name}</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {sl.classId?.code}-{sl.sectionId?.name} · {sl.teacherId?.firstName}{' '}
                                  {sl.teacherId?.lastName || ''}
                                  {sl.room ? ` · ${sl.room}` : ''}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {canUpdate && (
                                  <button
                                    type="button"
                                    title="Edit slot"
                                    onClick={() => openEditModal(sl)}
                                    className="text-muted-foreground hover:text-primary"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    title="Remove slot"
                                    onClick={() => deleteSlot.mutate(sl._id)}
                                    className="text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingSlot(null);
        }}
        title={editingSlot ? 'Edit Period Assignment' : 'Schedule Timetable Slot'}
      >
        <form onSubmit={form.handleSubmit(onSubmitSlot)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Session</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('academicSessionId', { required: true })}
              >
                {(sessions || []).map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Day</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('dayOfWeek')}
              >
                {DAYS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Class</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('classId', {
                  required: true,
                  onChange: () => form.setValue('sectionId', '')
                })}
              >
                <option value="">Select</option>
                {(classes || []).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Section</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('sectionId', { required: true })}
              >
                <option value="">Select</option>
                {(sections || [])
                  .filter((s) => !modalClassId || s.classId?._id === modalClassId)
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {modalClassId ? `Section ${s.name}` : `${s.classId?.name} - ${s.name}`}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Label>Period</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('periodId', { required: true })}
              >
                {(periods || [])
                  .filter((p) => !p.isBreak)
                  .map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.startTime})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Label>Subject</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('subjectId', { required: true })}
              >
                {(subjects || []).map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Teacher</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('teacherId', { required: true })}
              >
                {(teachers || []).map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.firstName} {t.lastName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Room</Label>
              <Input {...form.register('room')} placeholder="Room 101" />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setModalOpen(false);
                setEditingSlot(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {editingSlot ? 'Save Changes' : 'Schedule'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
