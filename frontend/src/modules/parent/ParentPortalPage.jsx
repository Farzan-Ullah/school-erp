import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookMarked,
  Bus,
  CalendarCheck2,
  Download,
  GraduationCap,
  IndianRupee,
  LogOut,
  Megaphone,
  Moon,
  Sun
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { clearSession } from '../../app/authSlice.js';
import { isSingleOriginHost } from '../../utils/tenantContext.js';
import { toggleTheme } from '../../app/uiSlice.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, KpiCard, Skeleton } from '../../components/common/ui.jsx';

export function ParentPortalPage() {
  const [selectedChildId, setSelectedChildId] = useState('');
  const [tab, setTab] = useState('overview');
  const { tenant, user, refreshToken } = useSelector((s) => s.auth);
  const theme = useSelector((s) => s.ui.theme);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();

  const { data: children, isLoading: childrenLoading } = useQuery({
    queryKey: ['parent-children'],
    queryFn: async () => (await apiClient.get('/parent/children')).data.data
  });

  useEffect(() => {
    if (children?.length && !selectedChildId) {
      setSelectedChildId(children[0]._id);
    }
  }, [children, selectedChildId]);

  const { data: attendance } = useQuery({
    queryKey: ['parent-attendance', selectedChildId],
    queryFn: async () => (await apiClient.get(`/parent/children/${selectedChildId}/attendance`)).data.data,
    enabled: Boolean(selectedChildId)
  });

  const { data: fees } = useQuery({
    queryKey: ['parent-fees', selectedChildId],
    queryFn: async () => (await apiClient.get(`/parent/children/${selectedChildId}/fees`)).data.data,
    enabled: Boolean(selectedChildId)
  });

  const { data: payments } = useQuery({
    queryKey: ['parent-payments', selectedChildId],
    queryFn: async () => (await apiClient.get(`/parent/children/${selectedChildId}/payments`)).data.data,
    enabled: Boolean(selectedChildId)
  });

  const { data: results } = useQuery({
    queryKey: ['parent-results', selectedChildId],
    queryFn: async () => (await apiClient.get(`/parent/children/${selectedChildId}/results`)).data.data,
    enabled: Boolean(selectedChildId)
  });

  const { data: homework } = useQuery({
    queryKey: ['parent-homework', selectedChildId],
    queryFn: async () => (await apiClient.get(`/parent/children/${selectedChildId}/homework`)).data.data,
    enabled: Boolean(selectedChildId)
  });

  const { data: transport } = useQuery({
    queryKey: ['parent-transport', selectedChildId],
    queryFn: async () => (await apiClient.get(`/parent/children/${selectedChildId}/transport`)).data.data,
    enabled: Boolean(selectedChildId)
  });

  const { data: announcements } = useQuery({
    queryKey: ['parent-announcements'],
    queryFn: async () => (await apiClient.get('/parent/announcements')).data.data
  });

  async function handleLogout() {
    try {
      await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // ignore
    } finally {
      dispatch(clearSession());
      if (isSingleOriginHost()) {
        window.sessionStorage.removeItem('dev_subdomain_override');
      }
      navigate('/login');
    }
  }

  async function downloadBlob(url, fallbackErr) {
    try {
      const res = await apiClient.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(res.data);
      window.open(blobUrl, '_blank');
    } catch (err) {
      toast.error(fallbackErr, getErrorMessage(err));
    }
  }

  const activeChild = (children || []).find((c) => c._id === selectedChildId);

  const navTabs = [
    { key: 'overview', label: 'Overview', icon: GraduationCap },
    { key: 'attendance', label: 'Attendance', icon: CalendarCheck2 },
    { key: 'fees', label: 'Fees & Receipts', icon: IndianRupee },
    { key: 'results', label: 'Results', icon: Award },
    { key: 'homework', label: 'Homework', icon: BookMarked },
    { key: 'transport', label: 'Transport & Notices', icon: Bus }
  ];

  return (
    <div className="min-h-screen bg-background pb-16 md:pb-0">
      <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-none">{tenant?.name || 'Parent Portal'}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Parent Portal · {user?.firstName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {children?.length > 0 && (
              <select
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
                value={selectedChildId}
                onChange={(e) => setSelectedChildId(e.target.value)}
              >
                {children.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.firstName} {c.lastName} ({c.currentClassId?.name})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => dispatch(toggleTheme())}
              className="flex h-8 w-8 items-center justify-center rounded-md border bg-background text-muted-foreground"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Button size="sm" variant="ghost" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:grid-cols-12">
        <aside className="hidden md:col-span-3 md:block">
          <div className="space-y-1 rounded-lg border bg-card p-2">
            {navTabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition ${
                    tab === t.key ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </aside>

        <main className="space-y-5 md:col-span-9">
          {childrenLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : !activeChild ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No linked student profiles found for your account.
              </CardContent>
            </Card>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-5">
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div>
                        <h2 className="text-lg font-semibold">
                          {activeChild.firstName} {activeChild.lastName}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Adm No: {activeChild.admissionNumber} · {activeChild.currentClassId?.name} -{' '}
                          {activeChild.currentSectionId?.name} · Roll: {activeChild.rollNumber ?? '—'}
                        </p>
                      </div>
                      <Badge variant="success">{activeChild.currentSessionId?.name}</Badge>
                    </CardContent>
                  </Card>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <KpiCard
                      title="Attendance"
                      value={`${attendance?.summary?.percentage ?? 0}%`}
                      subtitle={`${attendance?.summary?.presentDays ?? 0} / ${attendance?.summary?.totalDays ?? 0} days`}
                      icon={CalendarCheck2}
                    />
                    <KpiCard
                      title="Pending Fees"
                      value={`INR ${fees?.summary?.totalPending ?? 0}`}
                      subtitle={`Paid: INR ${fees?.summary?.totalPaid ?? 0}`}
                      icon={IndianRupee}
                    />
                    <KpiCard
                      title="Published Exams"
                      value={results?.length ?? 0}
                      subtitle="Report cards available"
                      icon={Award}
                    />
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Megaphone className="h-4 w-4 text-primary" />
                        Latest School Announcements
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {(announcements || []).slice(0, 4).map((n) => (
                        <div key={n._id} className="rounded-md border p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">{n.title}</span>
                            <Badge variant="secondary">{n.category}</Badge>
                          </div>
                          <p className="mt-1 text-muted-foreground">{n.body}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              )}

              {tab === 'attendance' && (
                <Card>
                  <CardHeader>
                    <CardTitle>
                      Attendance ({attendance?.summary?.percentage ?? 0}%)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b bg-muted/40">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {(attendance?.records || []).map((r) => (
                          <tr key={r._id}>
                            <td className="px-4 py-2.5">{new Date(r.date).toLocaleDateString()}</td>
                            <td className="px-4 py-2.5">
                              <Badge variant={r.status === 'absent' ? 'destructive' : 'success'}>
                                {r.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground">{r.remarks || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}

              {tab === 'fees' && (
                <div className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>Fee Installments</CardTitle></CardHeader>
                    <CardContent className="p-0">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b bg-muted/40">
                          <tr>
                            <th className="px-4 py-2.5">Title</th>
                            <th className="px-4 py-2.5">Due Date</th>
                            <th className="px-4 py-2.5">Balance</th>
                            <th className="px-4 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {(fees?.installments || []).map((inst) => (
                            <tr key={inst._id}>
                              <td className="px-4 py-2.5 font-medium">{inst.title}</td>
                              <td className="px-4 py-2.5">{new Date(inst.dueDate).toLocaleDateString()}</td>
                              <td className="px-4 py-2.5">INR {inst.balanceAmount}</td>
                              <td className="px-4 py-2.5"><Badge>{inst.status}</Badge></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle>Payment Receipts</CardTitle></CardHeader>
                    <CardContent className="p-0">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b bg-muted/40">
                          <tr>
                            <th className="px-4 py-2.5">Date</th>
                            <th className="px-4 py-2.5">Amount</th>
                            <th className="px-4 py-2.5">Receipt</th>
                            <th className="px-4 py-2.5 text-right">PDF</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {(payments || []).map((p) => (
                            <tr key={p._id}>
                              <td className="px-4 py-2.5">{new Date(p.paymentDate).toLocaleDateString()}</td>
                              <td className="px-4 py-2.5 font-semibold">INR {p.amount}</td>
                              <td className="px-4 py-2.5 font-mono">{p.receipt?.receiptNumber || '—'}</td>
                              <td className="px-4 py-2.5 text-right">
                                {p.receipt && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      downloadBlob(
                                        `/parent/children/${selectedChildId}/receipts/${p.receipt._id}/pdf`,
                                        'Receipt download failed'
                                      )
                                    }
                                  >
                                    <Download className="h-3.5 w-3.5" /> Receipt
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardContent>
                  </Card>
                </div>
              )}

              {tab === 'results' && (
                <div className="space-y-4">
                  {(results || []).length === 0 ? (
                    <Card>
                      <CardContent className="p-8 text-center text-xs text-muted-foreground">
                        No published examination results available yet.
                      </CardContent>
                    </Card>
                  ) : (
                    results.map((r) => (
                      <Card key={r._id}>
                        <CardHeader className="flex flex-row items-center justify-between">
                          <div>
                            <CardTitle>{r.examinationId?.name}</CardTitle>
                            <p className="text-xs text-muted-foreground">
                              {r.totalObtainedMarks}/{r.totalMaxMarks} ({r.percentage}%) · Grade: {r.overallGrade}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              downloadBlob(
                                `/parent/children/${selectedChildId}/results/${r.examinationId?._id}/report-card`,
                                'Report card download failed'
                              )
                            }
                          >
                            <Download className="h-3.5 w-3.5" /> Report Card PDF
                          </Button>
                        </CardHeader>
                        <CardContent className="p-0">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b bg-muted/40">
                              <tr>
                                <th className="px-4 py-2">Subject</th>
                                <th className="px-4 py-2">Marks</th>
                                <th className="px-4 py-2">Grade</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {r.subjectMarks.map((sm, idx) => (
                                <tr key={idx}>
                                  <td className="px-4 py-2">{sm.subjectId?.name}</td>
                                  <td className="px-4 py-2">{sm.obtainedMarks} / {sm.maxMarks}</td>
                                  <td className="px-4 py-2 font-semibold">{sm.grade}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}

              {tab === 'homework' && (
                <div className="space-y-3">
                  {(homework || []).map((hw) => (
                    <Card key={hw._id}>
                      <CardContent className="p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold">{hw.title}</span>
                          <Badge>{hw.subjectId?.name}</Badge>
                        </div>
                        <p className="mt-1.5 text-muted-foreground">{hw.description}</p>
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          Due: {new Date(hw.dueDate).toLocaleDateString()}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {tab === 'transport' && (
                <div className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>Assigned Transport</CardTitle></CardHeader>
                    <CardContent className="text-xs">
                      {!transport ? (
                        <p className="text-muted-foreground">No transport route assigned.</p>
                      ) : (
                        <div className="space-y-1.5">
                          <p>Route: <strong>{transport.route?.name} ({transport.route?.routeCode})</strong></p>
                          <p>Stop: <strong>{transport.stopId?.stopName}</strong> (Pickup: {transport.stopId?.pickupTime} · Drop: {transport.stopId?.dropTime})</p>
                          <p>Vehicle: <strong>{transport.route?.vehicleId?.registrationNumber || '—'}</strong></p>
                          <p>Driver: <strong>{transport.route?.driverId?.name || '—'} ({transport.route?.driverId?.phone || ''})</strong></p>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle>All School Announcements</CardTitle></CardHeader>
                    <CardContent className="space-y-2">
                      {(announcements || []).map((n) => (
                        <div key={n._id} className="rounded-md border p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">{n.title}</span>
                            <Badge variant="secondary">{n.category}</Badge>
                          </div>
                          <p className="mt-1 text-muted-foreground">{n.body}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Responsive mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t bg-card py-1.5 md:hidden">
        {navTabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex flex-col items-center px-2 py-1 text-[10px] ${
                tab === t.key ? 'text-primary font-semibold' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="mt-0.5 truncate max-w-[56px]">{t.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
