import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Award, FileText, Plus, CheckCircle2, Sparkles } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Modal } from '../../components/common/ui.jsx';

export function ExaminationsPage() {
  const [examModal, setExamModal] = useState(false);
  const [marksExam, setMarksExam] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [subjectEntries, setSubjectEntries] = useState({});
  const [teacherComment, setTeacherComment] = useState('');
  const [savingMarks, setSavingMarks] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: exams } = useQuery({
    queryKey: ['examinations'],
    queryFn: async () => (await apiClient.get('/examinations')).data.data
  });
  const { data: sessions } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });
  const { data: classes } = useQuery({
    queryKey: ['school-classes'],
    queryFn: async () => (await apiClient.get('/classes')).data.data
  });
  const { data: subjects } = useQuery({
    queryKey: ['school-subjects'],
    queryFn: async () => (await apiClient.get('/subjects')).data.data
  });
  const { data: gradingSystems } = useQuery({
    queryKey: ['grading-systems'],
    queryFn: async () => (await apiClient.get('/grading-systems')).data.data
  });
  const { data: studentsResp } = useQuery({
    queryKey: ['students-for-exam', marksExam?.classId?._id],
    queryFn: async () =>
      (await apiClient.get('/students', { params: { classId: marksExam?.classId?._id, limit: 200 } })).data,
    enabled: Boolean(marksExam)
  });
  const { data: examResults } = useQuery({
    queryKey: ['exam-results', marksExam?._id],
    queryFn: async () => (await apiClient.get(`/examinations/${marksExam._id}/results`)).data.data,
    enabled: Boolean(marksExam)
  });

  const examForm = useForm({ defaultValues: { examType: 'unit_test' } });

  const resultsByStudentId = useMemo(() => {
    const map = new Map();
    for (const r of examResults || []) {
      const sid = String(r.studentId?._id || r.studentId);
      map.set(sid, r);
    }
    return map;
  }, [examResults]);

  const currentStudentResult = selectedStudentId ? resultsByStudentId.get(String(selectedStudentId)) : null;

  useEffect(() => {
    if (!marksExam || !selectedStudentId) {
      setSubjectEntries({});
      setTeacherComment('');
      return;
    }
    const existing = resultsByStudentId.get(String(selectedStudentId));
    const savedBySubject = new Map();
    for (const sm of existing?.subjectMarks || []) {
      savedBySubject.set(String(sm.subjectId?._id || sm.subjectId), sm);
    }
    const nextEntries = {};
    for (const sub of subjects || []) {
      const prev = savedBySubject.get(String(sub._id));
      nextEntries[sub._id] = prev
        ? {
            maxMarks: String(prev.maxMarks),
            obtainedMarks: prev.isAbsent ? '0' : String(prev.obtainedMarks),
            isAbsent: Boolean(prev.isAbsent),
            grade: prev.grade || ''
          }
        : {
            maxMarks: '100',
            obtainedMarks: '',
            isAbsent: false,
            grade: ''
          };
    }
    setSubjectEntries(nextEntries);
    setTeacherComment(existing?.teacherComment || '');
  }, [marksExam, selectedStudentId, subjects, resultsByStudentId]);

  const publishMutation = useMutation({
    mutationFn: async (id) => apiClient.patch(`/examinations/${id}`, { status: 'published' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['examinations'] });
      toast.success('Examination results published to Parent Portal');
    }
  });

  const seedGradingMutation = useMutation({
    mutationFn: async () => apiClient.post('/grading-systems/seed-defaults'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['grading-systems'] });
      toast.success('Grading scale seeded', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  async function onCreateExam(values) {
    try {
      await apiClient.post('/examinations', values);
      queryClient.invalidateQueries({ queryKey: ['examinations'] });
      toast.success('Examination created');
      examForm.reset({ examType: 'unit_test' });
      setExamModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  function updateSubjectEntry(subjectId, patch) {
    setSubjectEntries((prev) => ({
      ...prev,
      [subjectId]: { ...(prev[subjectId] || { maxMarks: '100', obtainedMarks: '', isAbsent: false }), ...patch }
    }));
  }

  async function onSaveMarks(e) {
    e.preventDefault();
    if (!marksExam || !selectedStudentId) {
      toast.error('Select a student first');
      return;
    }

    const subjectMarks = [];
    for (const sub of subjects || []) {
      const row = subjectEntries[sub._id];
      if (!row) continue;
      if (!row.isAbsent && (row.obtainedMarks === '' || row.obtainedMarks === null || row.obtainedMarks === undefined)) {
        continue;
      }
      const maxMarks = Number(row.maxMarks || 100);
      const obtainedMarks = row.isAbsent ? 0 : Number(row.obtainedMarks);
      if (maxMarks <= 0 || Number.isNaN(obtainedMarks) || obtainedMarks < 0) {
        toast.error(`Invalid marks for ${sub.name}`);
        return;
      }
      subjectMarks.push({
        subjectId: sub._id,
        maxMarks,
        obtainedMarks,
        isAbsent: Boolean(row.isAbsent)
      });
    }

    if (subjectMarks.length === 0) {
      toast.error('Enter marks for at least one subject');
      return;
    }

    setSavingMarks(true);
    try {
      await apiClient.post(`/examinations/${marksExam._id}/results`, {
        results: [
          {
            studentId: selectedStudentId,
            teacherComment,
            subjectMarks
          }
        ]
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['exam-results', marksExam._id] }),
        queryClient.invalidateQueries({ queryKey: ['examinations'] })
      ]);
      toast.success(`Marks saved for ${subjectMarks.length} subject${subjectMarks.length === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error('Failed to save marks', getErrorMessage(err));
    } finally {
      setSavingMarks(false);
    }
  }

  async function downloadReportCards(examId) {
    try {
      const res = await apiClient.get(`/examinations/${examId}/report-cards`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      window.open(url, '_blank');
    } catch (err) {
      toast.error('No results ready yet', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Examinations & Report Cards</h1>
          <p className="text-xs text-muted-foreground">Schedule exams, record subject marks, publish results, and print report cards.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => seedGradingMutation.mutate()} loading={seedGradingMutation.isPending}>
            <Sparkles className="h-4 w-4" />Seed Grading Scale
          </Button>
          <Button onClick={() => setExamModal(true)}><Plus className="h-4 w-4" />New Examination</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" />
            Examinations ({exams?.length || 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Exam Name</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(exams || []).map((ex) => (
                  <tr key={ex._id}>
                    <td className="px-4 py-3 font-medium">{ex.name}</td>
                    <td className="px-4 py-3 text-xs">{ex.classId?.name}</td>
                    <td className="px-4 py-3 text-xs capitalize">{ex.examType.replace('_', ' ')}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(ex.startDate).toLocaleDateString()} – {new Date(ex.endDate).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={ex.status === 'published' ? 'success' : 'default'}>{ex.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedStudentId('');
                          setMarksExam(ex);
                        }}
                      >
                        Enter Marks
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadReportCards(ex._id)}>
                        <FileText className="h-3.5 w-3.5" /> Report Cards
                      </Button>
                      {ex.status !== 'published' && (
                        <Button size="sm" onClick={() => publishMutation.mutate(ex._id)}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Publish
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

      <Card>
        <CardHeader>
          <CardTitle>Grading Scales ({gradingSystems?.length || 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {(gradingSystems || []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No custom grading scales configured yet. Click &quot;Seed Grading Scale&quot; to add a standard Nursery–Class 8 scale.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {(gradingSystems || []).map((gs) => (
                <div key={gs._id} className="rounded-md border p-3">
                  <div className="mb-1.5 flex items-center gap-2 font-medium">
                    <span>{gs.name}</span>
                    {gs.isDefault && <Badge variant="success">Default</Badge>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(gs.scale || []).map((band) => (
                      <Badge key={band.grade} variant="secondary">
                        {band.grade}: {band.minPercent}%–{band.maxPercent}%
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={examModal} onClose={() => setExamModal(false)} title="Create Examination">
        <form onSubmit={examForm.handleSubmit(onCreateExam)} className="space-y-3">
          <div><Label>Exam Name</Label><Input {...examForm.register('name', { required: true })} placeholder="Mid Term 2026" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Session</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...examForm.register('academicSessionId', { required: true })}>
                {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Class</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...examForm.register('classId', { required: true })}>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Exam Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...examForm.register('examType')}>
                <option value="unit_test">Unit Test</option>
                <option value="mid_term">Mid Term</option>
                <option value="final">Final</option>
                <option value="assessment">Assessment</option>
              </select>
            </div>
            <div />
            <div><Label>Start Date</Label><Input type="date" {...examForm.register('startDate', { required: true })} /></div>
            <div><Label>End Date</Label><Input type="date" {...examForm.register('endDate', { required: true })} /></div>
          </div>
          <div className="flex justify-end"><Button type="submit">Create Exam</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(marksExam)} onClose={() => setMarksExam(null)} title={`Enter Marks — ${marksExam?.name || ''}`}>
        <form onSubmit={onSaveMarks} className="space-y-3">
          <div>
            <Label>Student</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
            >
              <option value="">Select student</option>
              {(studentsResp?.data || []).map((s) => {
                const existing = resultsByStudentId.get(String(s._id));
                const savedCount = existing?.subjectMarks?.length || 0;
                return (
                  <option key={s._id} value={s._id}>
                    {s.admissionNumber} — {s.firstName} {s.lastName}
                    {savedCount > 0 ? ` (${savedCount} subjects · ${existing.percentage}%)` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedStudentId && (
            <>
              {currentStudentResult && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs">
                  <span>
                    Saved Total: <strong>{currentStudentResult.totalObtainedMarks} / {currentStudentResult.totalMaxMarks}</strong> ({currentStudentResult.percentage}%)
                  </span>
                  <Badge variant="success">Overall Grade: {currentStudentResult.overallGrade}</Badge>
                </div>
              )}

              {(subjects || []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No subjects found. Seed or add subjects in Academics first.</p>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-md border">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b bg-muted/80 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Subject</th>
                        <th className="px-2 py-2 w-24">Max</th>
                        <th className="px-2 py-2 w-28">Obtained</th>
                        <th className="px-2 py-2 text-center">Absent</th>
                        <th className="px-2 py-2 text-right">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {(subjects || []).map((sub) => {
                        const row = subjectEntries[sub._id] || { maxMarks: '100', obtainedMarks: '', isAbsent: false, grade: '' };
                        return (
                          <tr key={sub._id}>
                            <td className="px-3 py-2 font-medium">
                              {sub.name}
                              <span className="ml-1 text-[10px] text-muted-foreground">({sub.code})</span>
                            </td>
                            <td className="px-2 py-1.5">
                              <Input
                                type="number"
                                min="1"
                                className="h-8 text-xs"
                                value={row.maxMarks}
                                onChange={(e) => updateSubjectEntry(sub._id, { maxMarks: e.target.value })}
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <Input
                                type="number"
                                min="0"
                                max={row.maxMarks || 100}
                                className="h-8 text-xs"
                                placeholder="—"
                                disabled={row.isAbsent}
                                value={row.isAbsent ? '0' : row.obtainedMarks}
                                onChange={(e) => updateSubjectEntry(sub._id, { obtainedMarks: e.target.value })}
                              />
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(row.isAbsent)}
                                onChange={(e) => updateSubjectEntry(sub._id, { isAbsent: e.target.checked })}
                              />
                            </td>
                            <td className="px-2 py-1.5 text-right">
                              {row.grade ? <Badge variant="secondary">{row.grade}</Badge> : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <Label>Teacher Comment</Label>
                <Input
                  value={teacherComment}
                  onChange={(e) => setTeacherComment(e.target.value)}
                  placeholder="Good progress across all subjects"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setMarksExam(null)}>Close</Button>
            <Button type="submit" loading={savingMarks} disabled={!selectedStudentId}>Save Marks</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
