import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import {
  GraduationCap,
  Plus,
  Search,
  Upload,
  CreditCard,
  Sparkles,
  Eye,
  Edit3,
  Trash2,
  RotateCcw,
  Phone
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Label,
  Modal,
  Pagination,
  Skeleton
} from '../../components/common/ui.jsx';

const STATUS_BADGE_MAP = {
  active: 'success',
  promoted: 'default',
  transferred: 'warning',
  graduated: 'secondary',
  inactive: 'destructive'
};

function toDateInput(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function StudentsPage() {
  const permissions = useSelector((s) => s.auth.permissions || []);
  const canCreate = permissions.includes('students:create');
  const canUpdate = permissions.includes('students:update');
  const canDelete = permissions.includes('students:delete');
  const canExport = permissions.includes('students:export');

  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: studentsResp, isLoading } = useQuery({
    queryKey: ['students', search, classId, sectionId, statusFilter, genderFilter, page, pageSize],
    queryFn: async () =>
      (
        await apiClient.get('/students', {
          params: {
            search: search || undefined,
            classId: classId || undefined,
            sectionId: sectionId || undefined,
            status: statusFilter || undefined,
            gender: genderFilter || undefined,
            page,
            limit: pageSize
          }
        })
      ).data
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

  const form = useForm({ defaultValues: { gender: 'male', status: 'active' } });
  const selectedClassId = form.watch('currentClassId');

  function invalidateStudents() {
    ['students', 'student-detail', 'school-dashboard-overview', 'accounts-overview'].forEach((key) =>
      queryClient.invalidateQueries({ queryKey: [key] })
    );
  }

  const seedStudentsMutation = useMutation({
    mutationFn: async () => apiClient.post('/students/seed-defaults', { studentsPerSection: 3 }),
    onSuccess: (res) => {
      invalidateStudents();
      queryClient.invalidateQueries({ queryKey: ['school-classes'] });
      queryClient.invalidateQueries({ queryKey: ['school-sections'] });
      toast.success('Students seeded', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  const archiveMutation = useMutation({
    mutationFn: async (studentId) => apiClient.delete(`/students/${studentId}`),
    onSuccess: () => {
      invalidateStudents();
      toast.success('Student archived');
      setArchiveTarget(null);
    },
    onError: (err) => toast.error('Archive failed', getErrorMessage(err))
  });

  function openCreateModal() {
    setEditingStudent(null);
    form.reset({
      gender: 'male',
      status: 'active',
      admissionNumber: '',
      firstName: '',
      middleName: '',
      lastName: '',
      dob: '',
      bloodGroup: '',
      admissionDate: new Date().toISOString().slice(0, 10),
      currentSessionId: sessions?.find((s) => s.isCurrent)?._id || sessions?.[0]?._id || '',
      currentClassId: '',
      currentSectionId: '',
      rollNumber: '',
      previousSchool: '',
      address: '',
      city: '',
      state: '',
      pinCode: '',
      medicalNotes: '',
      emergencyNotes: '',
      primaryGuardianName: '',
      guardianPhone: '',
      guardianEmail: '',
      fatherName: '',
      motherName: '',
      guardianRelationship: 'Father'
    });
    setModalOpen(true);
  }

  function openEditModal(s) {
    setEditingStudent(s);
    form.reset({
      admissionNumber: s.admissionNumber || '',
      firstName: s.firstName || '',
      middleName: s.middleName || '',
      lastName: s.lastName || '',
      dob: toDateInput(s.dob),
      gender: s.gender || 'male',
      bloodGroup: s.bloodGroup || '',
      admissionDate: toDateInput(s.admissionDate),
      currentSessionId: s.currentSessionId?._id || s.currentSessionId || '',
      currentClassId: s.currentClassId?._id || s.currentClassId || '',
      currentSectionId: s.currentSectionId?._id || s.currentSectionId || '',
      rollNumber: s.rollNumber ?? '',
      previousSchool: s.previousSchool || '',
      address: s.address || '',
      city: s.city || '',
      state: s.state || '',
      pinCode: s.pinCode || '',
      medicalNotes: s.medicalNotes || '',
      emergencyNotes: s.emergencyNotes || '',
      status: s.status || 'active'
    });
    setModalOpen(true);
  }

  async function onSubmitStudent(values) {
    try {
      const payload = {
        admissionNumber: values.admissionNumber,
        firstName: values.firstName,
        middleName: values.middleName || '',
        lastName: values.lastName || '',
        dob: values.dob,
        gender: values.gender,
        bloodGroup: values.bloodGroup || '',
        admissionDate: values.admissionDate || undefined,
        currentSessionId: values.currentSessionId,
        currentClassId: values.currentClassId,
        currentSectionId: values.currentSectionId,
        rollNumber: values.rollNumber ? Number(values.rollNumber) : null,
        previousSchool: values.previousSchool || '',
        address: values.address || '',
        city: values.city || '',
        state: values.state || '',
        pinCode: values.pinCode || '',
        medicalNotes: values.medicalNotes || '',
        emergencyNotes: values.emergencyNotes || ''
      };

      if (editingStudent) {
        await apiClient.patch(`/students/${editingStudent._id}`, {
          ...payload,
          status: values.status || 'active'
        });
        toast.success('Student record updated');
      } else {
        await apiClient.post('/students', {
          ...payload,
          guardian:
            values.primaryGuardianName && values.guardianPhone
              ? {
                  fatherName: values.fatherName || '',
                  motherName: values.motherName || '',
                  primaryGuardianName: values.primaryGuardianName,
                  relationship: values.guardianRelationship || 'Father',
                  phone: values.guardianPhone,
                  email: values.guardianEmail || ''
                }
              : undefined
        });
        toast.success('Student admitted successfully');
      }

      invalidateStudents();
      form.reset({ gender: 'male', status: 'active' });
      setEditingStudent(null);
      setModalOpen(false);
    } catch (err) {
      toast.error(editingStudent ? 'Update failed' : 'Admission failed', getErrorMessage(err));
    }
  }

  const students = studentsResp?.data || [];
  const meta = studentsResp?.meta || { page: 1, totalPages: 1, total: students.length, limit: pageSize };
  const hasFilters = Boolean(search || classId || sectionId || statusFilter || genderFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Students ({meta.total ?? students.length})
          </h1>
          <p className="text-xs text-muted-foreground">
            Manage admissions, student records, guardians, promotions, and ID cards.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate && (
            <Button
              variant="outline"
              onClick={() => seedStudentsMutation.mutate()}
              loading={seedStudentsMutation.isPending}
            >
              <Sparkles className="h-4 w-4" />
              Seed Defaults
            </Button>
          )}
          {canCreate && (
            <Link to="/students/import">
              <Button variant="outline">
                <Upload className="h-4 w-4" />
                Excel Import
              </Button>
            </Link>
          )}
          {canExport && (
            <Link to="/students/id-cards">
              <Button variant="outline">
                <CreditCard className="h-4 w-4" />
                ID Cards
              </Button>
            </Link>
          )}
          {canCreate && (
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Admit Student
            </Button>
          )}
        </div>
      </div>

      {/* Filters & Page Size */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name or admission no..."
            className="pl-8"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <select
          aria-label="Filter by class"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setSectionId('');
            setPage(1);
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
          onChange={(e) => {
            setSectionId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Sections</option>
          {(sections || [])
            .filter((s) => !classId || s.classId?._id === classId)
            .map((s) => (
              <option key={s._id} value={s._id}>
                {classId ? `Section ${s.name}` : `${s.classId?.name || ''} - ${s.name}`}
              </option>
            ))}
        </select>

        <select
          aria-label="Filter by status"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="promoted">Promoted</option>
          <option value="transferred">Transferred</option>
          <option value="graduated">Graduated</option>
          <option value="inactive">Inactive</option>
        </select>

        <select
          aria-label="Filter by gender"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={genderFilter}
          onChange={(e) => {
            setGenderFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Genders</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </select>

        <select
          aria-label="Rows per page"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
            setPage(1);
          }}
        >
          <option value={10}>10 / page</option>
          <option value={20}>20 / page</option>
          <option value={50}>50 / page</option>
        </select>

        {hasFilters && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setClassId('');
              setSectionId('');
              setStatusFilter('');
              setGenderFilter('');
              setPage(1);
            }}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : students.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No matching students found"
          description={
            hasFilters
              ? 'Try clearing or adjusting your search filters.'
              : 'Admit your first student or import from Excel.'
          }
          action={
            hasFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setClassId('');
                  setSectionId('');
                  setStatusFilter('');
                  setGenderFilter('');
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            ) : (
              canCreate && (
                <Button size="sm" onClick={openCreateModal}>
                  Admit Student
                </Button>
              )
            )
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Adm No</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Class / Section</th>
                    <th className="px-4 py-3">Roll</th>
                    <th className="px-4 py-3">Primary Guardian</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {students.map((s) => {
                    const initials = `${s.firstName?.[0] || ''}${s.lastName?.[0] || ''}`.toUpperCase();
                    return (
                      <tr key={s._id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-mono text-xs">{s.admissionNumber}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                              {initials || 'S'}
                            </div>
                            <div className="min-w-0">
                              <Link
                                to={`/students/${s._id}`}
                                className="font-medium hover:text-primary hover:underline"
                              >
                                {s.firstName} {s.middleName ? `${s.middleName} ` : ''}
                                {s.lastName}
                              </Link>
                              <p className="text-[11px] capitalize text-muted-foreground">
                                {s.gender}
                                {s.bloodGroup ? ` · ${s.bloodGroup}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-medium">
                            {s.currentClassId?.name || '—'} - {s.currentSectionId?.name || '—'}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {s.currentSessionId?.name || ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">{s.rollNumber ?? '—'}</td>
                        <td className="px-4 py-3 text-xs">
                          {s.primaryGuardian ? (
                            <div>
                              <p className="font-medium">{s.primaryGuardian.name}</p>
                              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Phone className="h-3 w-3" />
                                {s.primaryGuardian.phone}
                              </p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Not linked</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_BADGE_MAP[s.status] || 'secondary'} className="capitalize">
                            {s.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            <Link to={`/students/${s._id}`}>
                              <Button size="sm" variant="outline" title="View profile">
                                <Eye className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">View</span>
                              </Button>
                            </Link>
                            {canUpdate && (
                              <Button
                                size="sm"
                                variant="outline"
                                title="Edit student"
                                onClick={() => openEditModal(s)}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                size="sm"
                                variant="outline"
                                title="Archive student"
                                className="text-destructive hover:bg-destructive/10"
                                onClick={() => setArchiveTarget(s)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={meta.page || page}
              totalPages={meta.totalPages || 1}
              totalItems={meta.total ?? students.length}
              pageSize={meta.limit || pageSize}
              onPageChange={setPage}
            />
          </CardContent>
        </Card>
      )}

      {/* Admit / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingStudent(null);
        }}
        title={editingStudent ? `Edit Student — ${editingStudent.admissionNumber}` : 'Admit New Student'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={form.handleSubmit(onSubmitStudent)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label>Admission Number *</Label>
              <Input {...form.register('admissionNumber', { required: true })} placeholder="ADM-2026-01" />
            </div>
            <div>
              <Label>First Name *</Label>
              <Input {...form.register('firstName', { required: true })} />
            </div>
            <div>
              <Label>Middle Name</Label>
              <Input {...form.register('middleName')} />
            </div>
            <div>
              <Label>Last Name</Label>
              <Input {...form.register('lastName')} />
            </div>
            <div>
              <Label>Date of Birth *</Label>
              <Input type="date" {...form.register('dob', { required: true })} />
            </div>
            <div>
              <Label>Gender *</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('gender')}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <Label>Blood Group</Label>
              <Input {...form.register('bloodGroup')} placeholder="B+" />
            </div>
            <div>
              <Label>Admission Date</Label>
              <Input type="date" {...form.register('admissionDate')} />
            </div>
            {editingStudent && (
              <div>
                <Label>Status</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register('status')}
                >
                  <option value="active">Active</option>
                  <option value="promoted">Promoted</option>
                  <option value="transferred">Transferred</option>
                  <option value="graduated">Graduated</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-4">
            <div>
              <Label>Session *</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('currentSessionId', { required: true })}
              >
                <option value="">Select</option>
                {(sessions || []).map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Class *</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('currentClassId', { required: true })}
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
              <Label>Section *</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register('currentSectionId', { required: true })}
              >
                <option value="">Select</option>
                {(sections || [])
                  .filter((s) => !selectedClassId || s.classId?._id === selectedClassId)
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Label>Roll Number</Label>
              <Input type="number" {...form.register('rollNumber')} />
            </div>
          </div>

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label>Address</Label>
              <Input {...form.register('address')} placeholder="Street / Locality" />
            </div>
            <div>
              <Label>Previous School</Label>
              <Input {...form.register('previousSchool')} placeholder="Optional" />
            </div>
            <div>
              <Label>City</Label>
              <Input {...form.register('city')} />
            </div>
            <div>
              <Label>State</Label>
              <Input {...form.register('state')} />
            </div>
            <div>
              <Label>PIN Code</Label>
              <Input {...form.register('pinCode')} />
            </div>
            <div>
              <Label>Medical Notes</Label>
              <Input {...form.register('medicalNotes')} placeholder="Allergies / conditions" />
            </div>
            <div className="sm:col-span-2">
              <Label>Emergency Notes</Label>
              <Input {...form.register('emergencyNotes')} placeholder="Instructions in case of emergency" />
            </div>
          </div>

          {!editingStudent && (
            <div className="border-t pt-3">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Primary Guardian (Optional)</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Primary Guardian Name</Label>
                  <Input {...form.register('primaryGuardianName')} placeholder="Father / Mother" />
                </div>
                <div>
                  <Label>Relationship</Label>
                  <Input {...form.register('guardianRelationship')} placeholder="Father" />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input {...form.register('guardianPhone')} placeholder="+91 98..." />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input type="email" {...form.register('guardianEmail')} />
                </div>
                <div>
                  <Label>Father Name</Label>
                  <Input {...form.register('fatherName')} />
                </div>
                <div>
                  <Label>Mother Name</Label>
                  <Input {...form.register('motherName')} />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setModalOpen(false);
                setEditingStudent(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {editingStudent ? 'Save Changes' : 'Admit Student'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Archive Confirmation Modal */}
      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive Student Record"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to archive{' '}
            <strong className="text-foreground">
              {archiveTarget?.firstName} {archiveTarget?.lastName}
            </strong>{' '}
            (<span className="font-mono">{archiveTarget?.admissionNumber}</span>)? Their financial and
            historical records will remain preserved.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={archiveMutation.isPending}
              onClick={() => archiveMutation.mutate(archiveTarget._id)}
            >
              Confirm Archive
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
