import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IndianRupee, Save } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Skeleton } from '../../components/common/ui.jsx';

export function StaffAttendancePage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [statuses, setStatuses] = useState({});
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: employeesResp, isLoading } = useQuery({
    queryKey: ['employees-active'],
    queryFn: async () => (await apiClient.get('/employees', { params: { limit: 200 } })).data
  });

  const { data: dayRecords } = useQuery({
    queryKey: ['staff-attendance', date],
    queryFn: async () => (await apiClient.get('/staff-attendance', { params: { date } })).data.data
  });

  const salaryMonth = date.slice(0, 7);
  const { data: monthAttPreview } = useQuery({
    queryKey: ['staff-attendance-month-preview', salaryMonth],
    queryFn: async () =>
      (await apiClient.get('/employees/salaries/attendance-preview', { params: { salaryMonth } })).data.data
  });

  const employees = useMemo(() => employeesResp?.data || [], [employeesResp]);
  const recordByEmp = useMemo(
    () => new Map((dayRecords || []).map((r) => [r.employeeId?._id || r.employeeId, r])),
    [dayRecords]
  );

  useEffect(() => {
    const next = {};
    for (const e of employees) next[e._id] = 'present';
    for (const rec of dayRecords || []) {
      const eid = rec.employeeId?._id || rec.employeeId;
      if (eid) next[eid] = rec.status;
    }
    setStatuses(next);
  }, [employees, dayRecords]);

  async function saveManual() {
    if (!employees.length) return;
    setSaving(true);
    try {
      const res = await apiClient.post('/staff-attendance', {
        date,
        records: employees.map((e) => ({
          employeeId: e._id,
          status: statuses[e._id] || 'present'
        }))
      });
      [
        'staff-attendance',
        'staff-attendance-month-preview',
        'employee-salaries',
        'accounts-overview',
        'employee-profile',
        'school-dashboard-overview'
      ].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      toast.success('Attendance saved & synced', res.data?.message || 'Staff attendance synced to Accounts payroll');
    } catch (err) {
      toast.error('Failed to save', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Staff Attendance</h1>
          <p className="text-xs text-muted-foreground">Combines biometric punch logs with manual attendance fallback.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Link to="/accounts?tab=salaries">
            <Button variant="outline">
              <IndianRupee className="h-4 w-4" />
              Payroll in Accounts
            </Button>
          </Link>
          <Button onClick={saveManual} loading={saving} disabled={!employees.length}>
            <Save className="h-4 w-4" />
            Save Manual Attendance
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardHeader><CardTitle>Employees ({employees.length})</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Working Hrs</th>
                    <th className="px-4 py-3">Month ({salaryMonth})</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {employees.map((e) => {
                    const rec = recordByEmp.get(e._id);
                    const monthStats = monthAttPreview?.byEmployee?.[e._id];
                    return (
                      <tr key={e._id}>
                        <td className="px-4 py-3 font-mono text-xs">{e.employeeCode}</td>
                        <td className="px-4 py-3 font-medium">
                          <Link to={`/employees/${e._id}`} className="hover:underline">
                            {e.firstName} {e.lastName}
                          </Link>
                          <p className="text-xs font-normal text-muted-foreground">{e.designation}</p>
                        </td>
                        <td className="px-4 py-3">
                          {rec ? (
                            <Badge variant={rec.source === 'biometric' ? 'default' : 'secondary'}>
                              {rec.source}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not marked</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {rec?.workingMinutes ? `${(rec.workingMinutes / 60).toFixed(1)}h` : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {monthStats ? (
                            <span>
                              P:{monthStats.presentDays} · L:{monthStats.lateDays} · HD:{monthStats.halfDays} ·{' '}
                              <span className={monthStats.absentDays > 0 ? 'font-semibold text-destructive' : ''}>
                                A:{monthStats.absentDays}
                              </span>
                            </span>
                          ) : (
                            'No logs'
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                            value={statuses[e._id] || 'present'}
                            onChange={(ev) => setStatuses((p) => ({ ...p, [e._id]: ev.target.value }))}
                          >
                            <option value="present">Present</option>
                            <option value="absent">Absent</option>
                            <option value="late">Late</option>
                            <option value="half_day">Half Day</option>
                            <option value="leave">Leave</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
