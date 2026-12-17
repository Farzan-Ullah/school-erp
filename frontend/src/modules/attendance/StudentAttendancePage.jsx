import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, Save } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Skeleton } from '../../components/common/ui.jsx';

export function StudentAttendancePage() {
  const [tab, setTab] = useState('mark');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionId, setSessionId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [statuses, setStatuses] = useState({});
  const [saving, setSaving] = useState(false);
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
    queryKey: ['school-sections', classId],
    queryFn: async () => (await apiClient.get('/sections', { params: { classId: classId || undefined } })).data.data
  });

  useEffect(() => {
    if (sessions?.length && !sessionId) {
      const current = sessions.find((s) => s.isCurrent) || sessions[0];
      setSessionId(current._id);
    }
  }, [sessions, sessionId]);

  const { data: studentsResp, isLoading: studentsLoading } = useQuery({
    queryKey: ['attendance-students', sessionId, classId, sectionId],
    queryFn: async () =>
      (
        await apiClient.get('/students', {
          params: { sessionId, classId, sectionId, status: 'active', limit: 200 }
        })
      ).data,
    enabled: Boolean(sessionId && classId && sectionId)
  });

  const { data: existingAtt } = useQuery({
    queryKey: ['student-attendance', date, classId, sectionId],
    queryFn: async () =>
      (await apiClient.get('/student-attendance', { params: { date, classId, sectionId } })).data.data,
    enabled: Boolean(date && classId && sectionId)
  });

  const { data: reportData } = useQuery({
    queryKey: ['student-attendance-report', classId, sectionId],
    queryFn: async () =>
      (
        await apiClient.get('/student-attendance/report', {
          params: { classId: classId || undefined, sectionId: sectionId || undefined }
        })
      ).data.data,
    enabled: tab === 'report'
  });

  const students = useMemo(() => studentsResp?.data || [], [studentsResp]);

  useEffect(() => {
    const next = {};
    for (const s of students) next[s._id] = 'present';
    for (const rec of existingAtt || []) {
      const sid = rec.studentId?._id || rec.studentId;
      if (sid) next[sid] = rec.status;
    }
    setStatuses(next);
  }, [students, existingAtt]);

  async function saveAttendance() {
    if (!students.length) return;
    setSaving(true);
    try {
      const records = students.map((s) => ({
        studentId: s._id,
        status: statuses[s._id] || 'present'
      }));
      const res = await apiClient.post('/student-attendance', {
        academicSessionId: sessionId,
        classId,
        sectionId,
        date,
        allowOverwrite: Boolean(existingAtt?.length),
        records
      });
      queryClient.invalidateQueries({ queryKey: ['student-attendance'] });
      queryClient.invalidateQueries({ queryKey: ['school-dashboard-overview'] });
      toast.success('Attendance saved', res.data.message);
    } catch (err) {
      toast.error('Failed to save attendance', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Student Attendance</h1>
          <p className="text-xs text-muted-foreground">Daily class/section register and monthly percentage reports.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'mark' ? 'default' : 'outline'} onClick={() => setTab('mark')}>
            Daily Register
          </Button>
          <Button size="sm" variant={tab === 'report' ? 'default' : 'outline'} onClick={() => setTab('report')}>
            Attendance Report
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
          <div>
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label>Session</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
              {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Class</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(''); }}>
              <option value="">Select class</option>
              {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Section</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
              <option value="">Select section</option>
              {(sections || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      {tab === 'mark' ? (
        !classId || !sectionId ? (
          <Card>
            <CardContent className="p-8 text-center text-xs text-muted-foreground">
              Select a class and section to load the attendance register.
            </CardContent>
          </Card>
        ) : studentsLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <CalendarCheck2 className="h-4 w-4 text-primary" />
                Students ({students.length})
              </CardTitle>
              <Button onClick={saveAttendance} loading={saving} disabled={!students.length}>
                <Save className="h-4 w-4" />
                Save Attendance
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Roll</th>
                    <th className="px-4 py-2.5">Adm No</th>
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {students.map((s) => (
                    <tr key={s._id}>
                      <td className="px-4 py-2.5 text-xs">{s.rollNumber ?? '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{s.admissionNumber}</td>
                      <td className="px-4 py-2.5 font-medium">{s.firstName} {s.lastName}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {['present', 'absent', 'late', 'leave'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setStatuses((p) => ({ ...p, [s._id]: st }))}
                              className={`rounded-md border px-2.5 py-1 text-xs capitalize transition ${
                                statuses[s._id] === st
                                  ? st === 'absent'
                                    ? 'border-destructive bg-destructive text-destructive-foreground'
                                    : 'border-primary bg-primary text-primary-foreground'
                                  : 'bg-background hover:bg-accent'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )
      ) : (
        <Card>
          <CardHeader><CardTitle>Attendance Percentage Report</CardTitle></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Adm No</th>
                  <th className="px-4 py-2.5">Student</th>
                  <th className="px-4 py-2.5">Present</th>
                  <th className="px-4 py-2.5">Absent</th>
                  <th className="px-4 py-2.5">Total Days</th>
                  <th className="px-4 py-2.5">%</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(reportData || []).map((row) => (
                  <tr key={row.studentId}>
                    <td className="px-4 py-2.5 font-mono text-xs">{row.admissionNumber}</td>
                    <td className="px-4 py-2.5 font-medium">{row.name}</td>
                    <td className="px-4 py-2.5 text-xs">{row.presentDays}</td>
                    <td className="px-4 py-2.5 text-xs">{row.absentDays}</td>
                    <td className="px-4 py-2.5 text-xs">{row.totalDays}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={row.attendancePercent >= 75 ? 'success' : 'warning'}>
                        {row.attendancePercent}%
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
