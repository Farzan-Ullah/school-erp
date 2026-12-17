import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import {
  BookOpen,
  Calendar,
  Clock,
  Edit3,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Modal,
  Pagination,
  Skeleton
} from '../../components/common/ui.jsx';

const PAGE_SIZE = 10;

const TAB_CONFIG = {
  classes: {
    label: 'Classes',
    singular: 'Class',
    endpoint: '/classes',
    seedEndpoint: '/classes/seed-defaults',
    seedLabel: 'Seed Nursery–Class 8',
    keys: ['school-classes', 'school-sections']
  },
  sections: {
    label: 'Sections',
    singular: 'Section',
    endpoint: '/sections',
    seedEndpoint: '/classes/seed-defaults',
    seedLabel: 'Seed Default Sections',
    keys: ['school-classes', 'school-sections']
  },
  sessions: {
    label: 'Sessions',
    singular: 'Session',
    endpoint: '/academic-sessions',
    seedEndpoint: '/academic-sessions/seed-defaults',
    seedLabel: 'Seed Default Session',
    keys: ['academic-sessions']
  },
  subjects: {
    label: 'Subjects',
    singular: 'Subject',
    endpoint: '/subjects',
    seedEndpoint: '/subjects/seed-defaults',
    seedLabel: 'Seed Default Subjects',
    keys: ['school-subjects']
  },
  periods: {
    label: 'Periods',
    singular: 'Period',
    endpoint: '/periods',
    seedEndpoint: '/periods/seed-defaults',
    seedLabel: 'Seed Default Bell Schedule',
    keys: ['school-periods']
  },
  holidays: {
    label: 'Holidays',
    singular: 'Holiday',
    endpoint: '/holidays',
    seedEndpoint: '/holidays/seed-defaults',
    seedLabel: 'Seed Default Holidays',
    keys: ['school-holidays', 'academic-sessions']
  }
};

function toDateInput(val) {
  if (!val) return '';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function paginateItems(items = [], page = 1, pageSize = PAGE_SIZE) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const slice = items.slice((safePage - 1) * pageSize, safePage * pageSize);
  return { slice, page: safePage, totalPages, totalItems };
}

export function AcademicsPage() {
  const permissions = useSelector((s) => s.auth.permissions || []);
  const canCreate = permissions.includes('academics:create');
  const canUpdate = permissions.includes('academics:update');
  const canDelete = permissions.includes('academics:delete');
  const canEmployees = permissions.includes('employees:view');

  const [tab, setTab] = useState('classes');
  const [modalState, setModalState] = useState({ open: false, type: null, editing: null });
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Filters & pagination state
  const [sectionClassFilter, setSectionClassFilter] = useState('');
  const [subjectSearch, setSubjectSearch] = useState('');
  const [holidaySessionFilter, setHolidaySessionFilter] = useState('');
  const [pages, setPages] = useState({
    classes: 1,
    sections: 1,
    sessions: 1,
    subjects: 1,
    periods: 1,
    holidays: 1
  });

  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useForm();

  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });
  const { data: classes, isLoading: classesLoading } = useQuery({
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
  const { data: periods } = useQuery({
    queryKey: ['school-periods'],
    queryFn: async () => (await apiClient.get('/periods')).data.data
  });
  const { data: holidays } = useQuery({
    queryKey: ['school-holidays'],
    queryFn: async () => (await apiClient.get('/holidays')).data.data
  });
  const { data: teachersResp } = useQuery({
    queryKey: ['teachers-for-sections'],
    enabled: canEmployees,
    queryFn: async () => (await apiClient.get('/employees', { params: { staffType: 'teaching', limit: 100 } })).data
  });
  const teachers = teachersResp?.data || [];

  const activeConfig = TAB_CONFIG[tab] || TAB_CONFIG.classes;

  function invalidateFor(typeKey) {
    const cfg = TAB_CONFIG[typeKey] || activeConfig;
    cfg.keys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
    queryClient.invalidateQueries({ queryKey: ['school-dashboard-overview'] });
  }

  const seedMutation = useMutation({
    mutationFn: async () => apiClient.post(activeConfig.seedEndpoint),
    onSuccess: (res) => {
      invalidateFor(tab);
      toast.success('Defaults initialized', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  const setCurrentSession = useMutation({
    mutationFn: async (id) => apiClient.post(`/academic-sessions/${id}/set-current`),
    onSuccess: () => {
      invalidateFor('sessions');
      toast.success('Active academic session updated');
    },
    onError: (err) => toast.error('Failed to update current session', getErrorMessage(err))
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ type, id }) => apiClient.delete(`${TAB_CONFIG[type].endpoint}/${id}`),
    onSuccess: (_res, vars) => {
      invalidateFor(vars.type);
      toast.success(`${TAB_CONFIG[vars.type].singular} deleted`);
      setDeleteTarget(null);
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err))
  });

  function openCreateModal(type = tab) {
    const currentSess = (sessions || []).find((s) => s.isCurrent) || sessions?.[0];
    if (type === 'classes') {
      form.reset({
        name: '',
        code: '',
        levelOrder: (classes?.length || 0) + 1,
        isActive: true
      });
    } else if (type === 'sections') {
      form.reset({
        classId: sectionClassFilter || classes?.[0]?._id || '',
        name: '',
        capacity: 40,
        classTeacherId: '',
        isActive: true
      });
    } else if (type === 'sessions') {
      form.reset({
        name: '',
        startDate: '',
        endDate: '',
        status: 'active',
        isCurrent: false
      });
    } else if (type === 'subjects') {
      form.reset({
        name: '',
        code: '',
        type: 'core',
        isActive: true
      });
    } else if (type === 'periods') {
      form.reset({
        name: '',
        order: (periods?.length || 0) + 1,
        startTime: '08:30',
        endTime: '09:15',
        isBreak: false
      });
    } else if (type === 'holidays') {
      form.reset({
        academicSessionId: holidaySessionFilter || currentSess?._id || '',
        title: '',
        startDate: '',
        endDate: '',
        type: 'school',
        description: ''
      });
    }
    setModalState({ open: true, type, editing: null });
  }

  function openEditModal(type, item) {
    if (type === 'classes') {
      form.reset({
        name: item.name || '',
        code: item.code || '',
        levelOrder: item.levelOrder ?? 1,
        isActive: item.isActive !== false
      });
    } else if (type === 'sections') {
      form.reset({
        classId: item.classId?._id || item.classId || '',
        name: item.name || '',
        capacity: item.capacity ?? 40,
        classTeacherId: item.classTeacherId?._id || item.classTeacherId || '',
        isActive: item.isActive !== false
      });
    } else if (type === 'sessions') {
      form.reset({
        name: item.name || '',
        startDate: toDateInput(item.startDate),
        endDate: toDateInput(item.endDate),
        status: item.status || 'active',
        isCurrent: Boolean(item.isCurrent)
      });
    } else if (type === 'subjects') {
      form.reset({
        name: item.name || '',
        code: item.code || '',
        type: item.type || 'core',
        isActive: item.isActive !== false
      });
    } else if (type === 'periods') {
      form.reset({
        name: item.name || '',
        order: item.order ?? 1,
        startTime: item.startTime || '',
        endTime: item.endTime || '',
        isBreak: Boolean(item.isBreak)
      });
    } else if (type === 'holidays') {
      form.reset({
        academicSessionId: item.academicSessionId?._id || item.academicSessionId || '',
        title: item.title || '',
        startDate: toDateInput(item.startDate),
        endDate: toDateInput(item.endDate),
        type: item.type || 'school',
        description: item.description || ''
      });
    }
    setModalState({ open: true, type, editing: item });
  }

  function buildPayload(type, values) {
    if (type === 'sessions') {
      return {
        name: values.name,
        startDate: values.startDate,
        endDate: values.endDate,
        status: values.status || 'active',
        isCurrent: Boolean(values.isCurrent)
      };
    }
    if (type === 'classes') {
      return {
        name: values.name,
        code: values.code,
        levelOrder: Number(values.levelOrder),
        isActive: Boolean(values.isActive)
      };
    }
    if (type === 'sections') {
      return {
        classId: values.classId,
        name: values.name,
        capacity: Number(values.capacity || 40),
        classTeacherId: values.classTeacherId || null,
        isActive: Boolean(values.isActive)
      };
    }
    if (type === 'subjects') {
      return {
        name: values.name,
        code: values.code,
        type: values.type || 'core',
        isActive: Boolean(values.isActive)
      };
    }
    if (type === 'periods') {
      return {
        name: values.name,
        order: Number(values.order),
        startTime: values.startTime,
        endTime: values.endTime,
        isBreak: Boolean(values.isBreak)
      };
    }
    return {
      academicSessionId: values.academicSessionId,
      title: values.title,
      startDate: values.startDate,
      endDate: values.endDate,
      type: values.type || 'school',
      description: values.description || ''
    };
  }

  async function onSubmitModal(values) {
    const { type, editing } = modalState;
    if (!type) return;
    const cfg = TAB_CONFIG[type];
    try {
      const payload = buildPayload(type, values);
      if (editing) {
        await apiClient.patch(`${cfg.endpoint}/${editing._id}`, payload);
        toast.success(`${cfg.singular} updated`);
      } else {
        await apiClient.post(cfg.endpoint, payload);
        toast.success(`${cfg.singular} created`);
      }
      invalidateFor(type);
      form.reset();
      setModalState({ open: false, type: null, editing: null });
    } catch (err) {
      toast.error(`Failed to save ${cfg.singular.toLowerCase()}`, getErrorMessage(err));
    }
  }

  const filteredSections = useMemo(
    () => (sections || []).filter((s) => !sectionClassFilter || s.classId?._id === sectionClassFilter),
    [sections, sectionClassFilter]
  );

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return subjects || [];
    return (subjects || []).filter(
      (sub) => sub.name.toLowerCase().includes(q) || sub.code.toLowerCase().includes(q)
    );
  }, [subjects, subjectSearch]);

  const filteredHolidays = useMemo(
    () =>
      (holidays || []).filter(
        (h) =>
          !holidaySessionFilter ||
          (h.academicSessionId?._id || h.academicSessionId) === holidaySessionFilter
      ),
    [holidays, holidaySessionFilter]
  );

  const classesPaged = paginateItems(classes || [], pages.classes);
  const sectionsPaged = paginateItems(filteredSections, pages.sections);
  const sessionsPaged = paginateItems(sessions || [], pages.sessions);
  const subjectsPaged = paginateItems(filteredSubjects, pages.subjects);
  const periodsPaged = paginateItems(periods || [], pages.periods);
  const holidaysPaged = paginateItems(filteredHolidays, pages.holidays);

  const setTabPage = (key, p) => setPages((prev) => ({ ...prev, [key]: p }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Academics &amp; Classes</h1>
          <p className="text-xs text-muted-foreground">
            Create, edit, or remove academic sessions, classes, sections, subjects, bell periods, and holidays.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate && (
            <Button variant="outline" onClick={() => seedMutation.mutate()} loading={seedMutation.isPending}>
              <Sparkles className="h-4 w-4" />
              {activeConfig.seedLabel}
            </Button>
          )}
          {canCreate && (
            <Button onClick={() => openCreateModal(tab)}>
              <Plus className="h-4 w-4" />
              Add {activeConfig.singular}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {Object.entries(TAB_CONFIG).map(([key, cfg]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? 'default' : 'ghost'}
            onClick={() => setTab(key)}
          >
            {cfg.label}
          </Button>
        ))}
      </div>

      {/* Classes Tab */}
      {tab === 'classes' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-primary" />
              Classes ({classes?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {classesLoading ? (
              <div className="p-4"><Skeleton className="h-40 w-full" /></div>
            ) : classesPaged.slice.length === 0 ? (
              <p className="p-8 text-center text-xs text-muted-foreground">
                No classes configured yet. Add a class or seed Nursery–Class 8 defaults.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Order</th>
                        <th className="px-4 py-2.5">Class Name</th>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Sections</th>
                        <th className="px-4 py-2.5">Status</th>
                        {(canUpdate || canDelete) && <th className="px-4 py-2.5 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {classesPaged.slice.map((c) => {
                        const clsSections = (sections || []).filter((s) => s.classId?._id === c._id);
                        return (
                          <tr key={c._id} className="hover:bg-muted/20">
                            <td className="px-4 py-2.5 text-xs text-muted-foreground">{c.levelOrder}</td>
                            <td className="px-4 py-2.5 font-medium">{c.name}</td>
                            <td className="px-4 py-2.5 font-mono text-xs">{c.code}</td>
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap gap-1">
                                {clsSections.length === 0 ? (
                                  <span className="text-xs text-muted-foreground">None</span>
                                ) : (
                                  clsSections.map((s) => (
                                    <Badge key={s._id} variant="secondary">{s.name}</Badge>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant={c.isActive !== false ? 'success' : 'secondary'}>
                                {c.isActive !== false ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            {(canUpdate || canDelete) && (
                              <td className="px-4 py-2.5">
                                <div className="flex justify-end gap-1.5">
                                  {canUpdate && (
                                    <Button size="sm" variant="outline" onClick={() => openEditModal('classes', c)}>
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canDelete && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive hover:bg-destructive/10"
                                      onClick={() => setDeleteTarget({ type: 'classes', id: c._id, label: c.name })}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={classesPaged.page}
                  totalPages={classesPaged.totalPages}
                  totalItems={classesPaged.totalItems}
                  pageSize={PAGE_SIZE}
                  onPageChange={(p) => setTabPage('classes', p)}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Sections Tab */}
      {tab === 'sections' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Filter sections by class"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={sectionClassFilter}
              onChange={(e) => {
                setSectionClassFilter(e.target.value);
                setTabPage('sections', 1);
              }}
            >
              <option value="">All Classes</option>
              {(classes || []).map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">{filteredSections.length} section(s)</span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-primary" />
                Sections ({filteredSections.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {sectionsPaged.slice.length === 0 ? (
                <p className="p-8 text-center text-xs text-muted-foreground">No sections found.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">Class</th>
                          <th className="px-4 py-2.5">Section</th>
                          <th className="px-4 py-2.5">Capacity</th>
                          <th className="px-4 py-2.5">Class Teacher</th>
                          <th className="px-4 py-2.5">Status</th>
                          {(canUpdate || canDelete) && <th className="px-4 py-2.5 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {sectionsPaged.slice.map((s) => (
                          <tr key={s._id} className="hover:bg-muted/20">
                            <td className="px-4 py-2.5 font-medium">{s.classId?.name || '—'}</td>
                            <td className="px-4 py-2.5">Section {s.name}</td>
                            <td className="px-4 py-2.5 text-xs">{s.capacity} seats</td>
                            <td className="px-4 py-2.5 text-xs text-muted-foreground">
                              {s.classTeacherId
                                ? `${s.classTeacherId.firstName} ${s.classTeacherId.lastName || ''}`.trim()
                                : 'Unassigned'}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant={s.isActive !== false ? 'success' : 'secondary'}>
                                {s.isActive !== false ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            {(canUpdate || canDelete) && (
                              <td className="px-4 py-2.5">
                                <div className="flex justify-end gap-1.5">
                                  {canUpdate && (
                                    <Button size="sm" variant="outline" onClick={() => openEditModal('sections', s)}>
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canDelete && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive hover:bg-destructive/10"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: 'sections',
                                          id: s._id,
                                          label: `${s.classId?.name || ''} - ${s.name}`
                                        })
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={sectionsPaged.page}
                    totalPages={sectionsPaged.totalPages}
                    totalItems={sectionsPaged.totalItems}
                    pageSize={PAGE_SIZE}
                    onPageChange={(p) => setTabPage('sections', p)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Sessions Tab */}
      {tab === 'sessions' && (
        <Card>
          <CardContent className="p-0">
            {sessionsLoading ? (
              <div className="p-4"><Skeleton className="h-32 w-full" /></div>
            ) : sessionsPaged.slice.length === 0 ? (
              <p className="p-8 text-center text-xs text-muted-foreground">No academic sessions found.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Session</th>
                        <th className="px-4 py-2.5">Dates</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {sessionsPaged.slice.map((s) => (
                        <tr key={s._id} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5 font-medium">{s.name}</td>
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">
                            {new Date(s.startDate).toLocaleDateString('en-IN')} – {new Date(s.endDate).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge variant={s.isCurrent ? 'success' : 'secondary'} className="capitalize">
                              {s.isCurrent ? 'Current' : s.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              {!s.isCurrent && canUpdate && (
                                <Button size="sm" variant="outline" onClick={() => setCurrentSession.mutate(s._id)}>
                                  Set Current
                                </Button>
                              )}
                              {canUpdate && (
                                <Button size="sm" variant="outline" onClick={() => openEditModal('sessions', s)}>
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canDelete && !s.isCurrent && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-destructive hover:bg-destructive/10"
                                  onClick={() => setDeleteTarget({ type: 'sessions', id: s._id, label: s.name })}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={sessionsPaged.page}
                  totalPages={sessionsPaged.totalPages}
                  totalItems={sessionsPaged.totalItems}
                  pageSize={PAGE_SIZE}
                  onPageChange={(p) => setTabPage('sessions', p)}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Subjects Tab */}
      {tab === 'subjects' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative max-w-xs flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search subject name or code..."
                className="pl-8"
                value={subjectSearch}
                onChange={(e) => {
                  setSubjectSearch(e.target.value);
                  setTabPage('subjects', 1);
                }}
              />
            </div>
            <span className="text-xs text-muted-foreground">{filteredSubjects.length} subject(s)</span>
          </div>

          <Card>
            <CardContent className="p-0">
              {subjectsPaged.slice.length === 0 ? (
                <p className="p-8 text-center text-xs text-muted-foreground">No subjects found.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">Subject</th>
                          <th className="px-4 py-2.5">Code</th>
                          <th className="px-4 py-2.5">Type</th>
                          <th className="px-4 py-2.5">Status</th>
                          {(canUpdate || canDelete) && <th className="px-4 py-2.5 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {subjectsPaged.slice.map((sub) => (
                          <tr key={sub._id} className="hover:bg-muted/20">
                            <td className="px-4 py-2.5 font-medium">{sub.name}</td>
                            <td className="px-4 py-2.5 font-mono text-xs">{sub.code}</td>
                            <td className="px-4 py-2.5 text-xs capitalize">{sub.type}</td>
                            <td className="px-4 py-2.5">
                              <Badge variant={sub.isActive !== false ? 'success' : 'secondary'}>
                                {sub.isActive !== false ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            {(canUpdate || canDelete) && (
                              <td className="px-4 py-2.5">
                                <div className="flex justify-end gap-1.5">
                                  {canUpdate && (
                                    <Button size="sm" variant="outline" onClick={() => openEditModal('subjects', sub)}>
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canDelete && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive hover:bg-destructive/10"
                                      onClick={() => setDeleteTarget({ type: 'subjects', id: sub._id, label: sub.name })}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={subjectsPaged.page}
                    totalPages={subjectsPaged.totalPages}
                    totalItems={subjectsPaged.totalItems}
                    pageSize={PAGE_SIZE}
                    onPageChange={(p) => setTabPage('subjects', p)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Periods Tab */}
      {tab === 'periods' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-primary" />
              Bell Schedule &amp; Periods ({periods?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {periodsPaged.slice.length === 0 ? (
              <p className="p-8 text-center text-xs text-muted-foreground">No periods configured yet.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Order</th>
                        <th className="px-4 py-2.5">Name</th>
                        <th className="px-4 py-2.5">Timing</th>
                        <th className="px-4 py-2.5">Type</th>
                        {(canUpdate || canDelete) && <th className="px-4 py-2.5 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {periodsPaged.slice.map((p) => (
                        <tr key={p._id} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5 text-xs">{p.order}</td>
                          <td className="px-4 py-2.5 font-medium">{p.name}</td>
                          <td className="px-4 py-2.5 font-mono text-xs">{p.startTime} – {p.endTime}</td>
                          <td className="px-4 py-2.5">
                            <Badge variant={p.isBreak ? 'warning' : 'secondary'}>
                              {p.isBreak ? 'Break' : 'Class Period'}
                            </Badge>
                          </td>
                          {(canUpdate || canDelete) && (
                            <td className="px-4 py-2.5">
                              <div className="flex justify-end gap-1.5">
                                {canUpdate && (
                                  <Button size="sm" variant="outline" onClick={() => openEditModal('periods', p)}>
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                {canDelete && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive hover:bg-destructive/10"
                                    onClick={() => setDeleteTarget({ type: 'periods', id: p._id, label: p.name })}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={periodsPaged.page}
                  totalPages={periodsPaged.totalPages}
                  totalItems={periodsPaged.totalItems}
                  pageSize={PAGE_SIZE}
                  onPageChange={(p) => setTabPage('periods', p)}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Holidays Tab */}
      {tab === 'holidays' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Filter holidays by session"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={holidaySessionFilter}
              onChange={(e) => {
                setHolidaySessionFilter(e.target.value);
                setTabPage('holidays', 1);
              }}
            >
              <option value="">All Academic Sessions</option>
              {(sessions || []).map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">{filteredHolidays.length} holiday(s)</span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4 text-primary" />
                School Holidays ({filteredHolidays.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {holidaysPaged.slice.length === 0 ? (
                <p className="p-8 text-center text-xs text-muted-foreground">No holidays found.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">Title</th>
                          <th className="px-4 py-2.5">Session</th>
                          <th className="px-4 py-2.5">Dates</th>
                          <th className="px-4 py-2.5">Type</th>
                          {(canUpdate || canDelete) && <th className="px-4 py-2.5 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {holidaysPaged.slice.map((h) => (
                          <tr key={h._id} className="hover:bg-muted/20">
                            <td className="px-4 py-2.5">
                              <p className="font-medium">{h.title}</p>
                              {h.description && <p className="text-xs text-muted-foreground">{h.description}</p>}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-muted-foreground">
                              {h.academicSessionId?.name || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-muted-foreground">
                              {new Date(h.startDate).toLocaleDateString('en-IN')} – {new Date(h.endDate).toLocaleDateString('en-IN')}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant="secondary" className="capitalize">{h.type}</Badge>
                            </td>
                            {(canUpdate || canDelete) && (
                              <td className="px-4 py-2.5">
                                <div className="flex justify-end gap-1.5">
                                  {canUpdate && (
                                    <Button size="sm" variant="outline" onClick={() => openEditModal('holidays', h)}>
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canDelete && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive hover:bg-destructive/10"
                                      onClick={() => setDeleteTarget({ type: 'holidays', id: h._id, label: h.title })}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={holidaysPaged.page}
                    totalPages={holidaysPaged.totalPages}
                    totalItems={holidaysPaged.totalItems}
                    pageSize={PAGE_SIZE}
                    onPageChange={(p) => setTabPage('holidays', p)}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalState.open}
        onClose={() => setModalState({ open: false, type: null, editing: null })}
        title={`${modalState.editing ? 'Edit' : 'Add'} ${
          modalState.type ? TAB_CONFIG[modalState.type]?.singular : ''
        }`}
      >
        <form onSubmit={form.handleSubmit(onSubmitModal)} className="space-y-3">
          {modalState.type === 'sessions' && (
            <>
              <div>
                <Label>Session Name *</Label>
                <Input {...form.register('name', { required: true })} placeholder="2026-2027" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Start Date *</Label>
                  <Input type="date" {...form.register('startDate', { required: true })} />
                </div>
                <div>
                  <Label>End Date *</Label>
                  <Input type="date" {...form.register('endDate', { required: true })} />
                </div>
              </div>
              <div>
                <Label>Status</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register('status')}
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" {...form.register('isCurrent')} /> Set as current active session
              </label>
            </>
          )}

          {modalState.type === 'classes' && (
            <>
              <div>
                <Label>Class Name *</Label>
                <Input {...form.register('name', { required: true })} placeholder="Class 1" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Code *</Label>
                  <Input {...form.register('code', { required: true })} placeholder="C1" />
                </div>
                <div>
                  <Label>Level Order *</Label>
                  <Input type="number" {...form.register('levelOrder', { required: true })} placeholder="3" />
                </div>
              </div>
              {modalState.editing && (
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" {...form.register('isActive')} /> Active class
                </label>
              )}
            </>
          )}

          {modalState.type === 'sections' && (
            <>
              <div>
                <Label>Class *</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register('classId', { required: true })}
                >
                  <option value="">Select Class</option>
                  {(classes || []).map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Section Name *</Label>
                  <Input {...form.register('name', { required: true })} placeholder="A" />
                </div>
                <div>
                  <Label>Capacity</Label>
                  <Input type="number" {...form.register('capacity')} />
                </div>
              </div>
              {canEmployees && (
                <div>
                  <Label>Class Teacher (Optional)</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    {...form.register('classTeacherId')}
                  >
                    <option value="">Unassigned</option>
                    {teachers.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.firstName} {t.lastName || ''} ({t.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {modalState.editing && (
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" {...form.register('isActive')} /> Active section
                </label>
              )}
            </>
          )}

          {modalState.type === 'subjects' && (
            <>
              <div>
                <Label>Subject Name *</Label>
                <Input {...form.register('name', { required: true })} placeholder="Mathematics" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Code *</Label>
                  <Input {...form.register('code', { required: true })} placeholder="MATH" />
                </div>
                <div>
                  <Label>Type</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    {...form.register('type')}
                  >
                    <option value="core">Core</option>
                    <option value="elective">Elective</option>
                    <option value="activity">Activity</option>
                  </select>
                </div>
              </div>
              {modalState.editing && (
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" {...form.register('isActive')} /> Active subject
                </label>
              )}
            </>
          )}

          {modalState.type === 'periods' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Name *</Label>
                  <Input {...form.register('name', { required: true })} placeholder="Period 1" />
                </div>
                <div>
                  <Label>Order *</Label>
                  <Input type="number" {...form.register('order', { required: true })} placeholder="1" />
                </div>
                <div>
                  <Label>Start Time (HH:mm) *</Label>
                  <Input type="time" {...form.register('startTime', { required: true })} />
                </div>
                <div>
                  <Label>End Time (HH:mm) *</Label>
                  <Input type="time" {...form.register('endTime', { required: true })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" {...form.register('isBreak')} /> Break period
              </label>
            </>
          )}

          {modalState.type === 'holidays' && (
            <>
              <div>
                <Label>Academic Session *</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register('academicSessionId', { required: true })}
                >
                  {(sessions || []).map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Holiday Title *</Label>
                <Input {...form.register('title', { required: true })} placeholder="Independence Day" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Start Date *</Label>
                  <Input type="date" {...form.register('startDate', { required: true })} />
                </div>
                <div>
                  <Label>End Date *</Label>
                  <Input type="date" {...form.register('endDate', { required: true })} />
                </div>
              </div>
              <div>
                <Label>Type</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register('type')}
                >
                  <option value="public">Public</option>
                  <option value="school">School</option>
                  <option value="vacation">Vacation</option>
                </select>
              </div>
              <div>
                <Label>Description</Label>
                <Input {...form.register('description')} placeholder="Optional note" />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalState({ open: false, type: null, editing: null })}
            >
              Cancel
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {modalState.editing ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget ? TAB_CONFIG[deleteTarget.type]?.singular : ''}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete <strong className="text-foreground">{deleteTarget?.label}</strong>? This
            action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate({ type: deleteTarget.type, id: deleteTarget.id })}
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
