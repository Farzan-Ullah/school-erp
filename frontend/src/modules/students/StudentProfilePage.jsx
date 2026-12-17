import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpCircle,
  Award,
  Bus,
  CalendarCheck2,
  Camera,
  CreditCard,
  Download,
  Edit3,
  FileText,
  IndianRupee,
  Mail,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Wallet
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Modal,
  Pagination,
  Skeleton
} from '../../components/common/ui.jsx';

const STATUS_BADGE = {
  active: 'success',
  promoted: 'default',
  transferred: 'warning',
  graduated: 'secondary',
  inactive: 'destructive'
};

const ATTENDANCE_BADGE = {
  present: 'success',
  late: 'warning',
  leave: 'secondary',
  absent: 'destructive'
};

function toDateInput(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatInr(val) {
  return `INR ${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export function StudentProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const photoInputRef = useRef(null);

  const permissions = useSelector((s) => s.auth.permissions || []);
  const canUpdate = permissions.includes('students:update');
  const canDelete = permissions.includes('students:delete');
  const canExport = permissions.includes('students:export');
  const canCreateUsers = permissions.includes('roles_users:create');

  const [activeTab, setActiveTab] = useState('overview');
  const [photoSrc, setPhotoSrc] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [attPage, setAttPage] = useState(1);

  const [editOpen, setEditOpen] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [guardianModal, setGuardianModal] = useState({ open: false, editing: null });
  const [portalGuardian, setPortalGuardian] = useState(null);
  const [docOpen, setDocOpen] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['student-detail', id],
    queryFn: async () => (await apiClient.get(`/students/${id}`)).data.data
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

  // Load authenticated signed student photo via blob URL so it works cleanly across subdomains and localhost
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    async function loadPhoto() {
      if (!data?.photoUrl) {
        setPhotoSrc('');
        return;
      }
      try {
        const cleanPath = data.photoUrl.replace('/api/v1', '');
        const res = await apiClient.get(cleanPath, { responseType: 'blob' });
        if (!active) return;
        objectUrl = window.URL.createObjectURL(res.data);
        setPhotoSrc(objectUrl);
      } catch {
        if (active) setPhotoSrc('');
      }
    }
    loadPhoto();
    return () => {
      active = false;
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [data?.photoUrl]);

  const editForm = useForm();
  const promoteForm = useForm();
  const transferForm = useForm({ defaultValues: { transferType: 'internal_section' } });
  const guardianForm = useForm({ defaultValues: { relationship: 'Father', isPrimary: true } });
  const portalForm = useForm();
  const docForm = useForm({ defaultValues: { documentType: 'birth_certificate' } });

  const editClassId = editForm.watch('currentClassId');
  const promoteClassId = promoteForm.watch('toClassId');
  const transferType = transferForm.watch('transferType');
  const transferClassId = transferForm.watch('toClassId');

  function invalidateProfile() {
    ['student-detail', 'students', 'school-dashboard-overview'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] })
    );
  }

  const archiveMutation = useMutation({
    mutationFn: async () => apiClient.delete(`/students/${id}`),
    onSuccess: () => {
      invalidateProfile();
      toast.success('Student archived');
      navigate('/students');
    },
    onError: (err) => toast.error('Archive failed', getErrorMessage(err))
  });

  const unlinkGuardianMutation = useMutation({
    mutationFn: async (guardianId) => apiClient.delete(`/students/${id}/guardians/${guardianId}`),
    onSuccess: () => {
      invalidateProfile();
      toast.success('Guardian unlinked');
    },
    onError: (err) => toast.error('Unlink failed', getErrorMessage(err))
  });

  const deleteDocMutation = useMutation({
    mutationFn: async (docId) => apiClient.delete(`/students/${id}/documents/${docId}`),
    onSuccess: () => {
      invalidateProfile();
      toast.success('Document removed');
    },
    onError: (err) => toast.error('Delete failed', getErrorMessage(err))
  });

  async function downloadIdCard(template = 'classic') {
    try {
      const res = await apiClient.get(`/students/${id}/id-card`, {
        params: { template },
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(res.data);
      window.open(url, '_blank');
    } catch (err) {
      toast.error('Failed to generate ID card', getErrorMessage(err));
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      await apiClient.post(`/students/${id}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      invalidateProfile();
      toast.success('Student photo updated');
    } catch (err) {
      toast.error('Photo upload failed', getErrorMessage(err));
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  }

  function openEditProfile() {
    const s = data?.student;
    if (!s) return;
    editForm.reset({
      admissionNumber: s.admissionNumber || '',
      firstName: s.firstName || '',
      middleName: s.middleName || '',
      lastName: s.lastName || '',
      dob: toDateInput(s.dob),
      gender: s.gender || 'male',
      bloodGroup: s.bloodGroup || '',
      admissionDate: toDateInput(s.admissionDate),
      currentSessionId: s.currentSessionId?._id || '',
      currentClassId: s.currentClassId?._id || '',
      currentSectionId: s.currentSectionId?._id || '',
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
    setEditOpen(true);
  }

  async function onUpdateStudent(values) {
    try {
      await apiClient.patch(`/students/${id}`, {
        ...values,
        rollNumber: values.rollNumber ? Number(values.rollNumber) : null
      });
      invalidateProfile();
      toast.success('Student profile updated');
      setEditOpen(false);
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    }
  }

  async function onPromote(values) {
    try {
      await apiClient.post(`/students/${id}/promote`, {
        ...values,
        newRollNumber: values.newRollNumber ? Number(values.newRollNumber) : null
      });
      invalidateProfile();
      toast.success('Student promoted');
      setPromoteOpen(false);
    } catch (err) {
      toast.error('Promotion failed', getErrorMessage(err));
    }
  }

  async function onTransfer(values) {
    try {
      await apiClient.post(`/students/${id}/transfer`, {
        ...values,
        toClassId: values.transferType === 'external_tc' ? null : values.toClassId || null,
        toSectionId: values.transferType === 'external_tc' ? null : values.toSectionId || null
      });
      invalidateProfile();
      toast.success('Transfer recorded');
      setTransferOpen(false);
    } catch (err) {
      toast.error('Transfer failed', getErrorMessage(err));
    }
  }

  function openAddGuardian() {
    guardianForm.reset({
      primaryGuardianName: '',
      relationship: 'Father',
      phone: '',
      alternatePhone: '',
      email: '',
      fatherName: '',
      motherName: '',
      occupation: '',
      address: '',
      emergencyContact: '',
      isPrimary: (data?.guardians || []).length === 0
    });
    setGuardianModal({ open: true, editing: null });
  }

  function openEditGuardian(link) {
    const g = link.guardianId || {};
    guardianForm.reset({
      primaryGuardianName: g.primaryGuardianName || '',
      relationship: link.relationship || g.relationship || 'Father',
      phone: g.phone || '',
      alternatePhone: g.alternatePhone || '',
      email: g.email || '',
      fatherName: g.fatherName || '',
      motherName: g.motherName || '',
      occupation: g.occupation || '',
      address: g.address || '',
      emergencyContact: g.emergencyContact || '',
      isPrimary: Boolean(link.isPrimary)
    });
    setGuardianModal({ open: true, editing: g._id });
  }

  async function onSaveGuardian(values) {
    try {
      if (guardianModal.editing) {
        await apiClient.patch(`/students/${id}/guardians/${guardianModal.editing}`, values);
        toast.success('Guardian details updated');
      } else {
        await apiClient.post(`/students/${id}/guardians`, values);
        toast.success('Guardian added');
      }
      invalidateProfile();
      setGuardianModal({ open: false, editing: null });
    } catch (err) {
      toast.error('Failed to save guardian', getErrorMessage(err));
    }
  }

  async function onEnablePortal(values) {
    if (!portalGuardian) return;
    try {
      await apiClient.post(`/students/${id}/guardians/${portalGuardian._id}/enable-portal`, values);
      invalidateProfile();
      toast.success('Parent portal login enabled');
      portalForm.reset();
      setPortalGuardian(null);
    } catch (err) {
      toast.error('Failed to enable parent portal', getErrorMessage(err));
    }
  }

  async function onUploadDocument(values) {
    const file = values.file?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', values.title || file.name);
      formData.append('documentType', values.documentType || 'other');
      await apiClient.post(`/students/${id}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      invalidateProfile();
      toast.success('Document uploaded');
      docForm.reset({ documentType: 'birth_certificate' });
      setDocOpen(false);
    } catch (err) {
      toast.error('Document upload failed', getErrorMessage(err));
    } finally {
      setUploadingDoc(false);
    }
  }

  async function downloadDocument(docId, title) {
    try {
      const res = await apiClient.get(`/students/${id}/documents/${docId}/download`);
      const signedPath = res.data.data.downloadUrl.replace('/api/v1', '');
      const blobRes = await apiClient.get(signedPath, { responseType: 'blob' });
      const url = window.URL.createObjectURL(blobRes.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = title || 'student-document';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Download failed', getErrorMessage(err));
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const student = data?.student;
  if (!student) return <p className="text-sm text-muted-foreground">Student not found.</p>;

  const initials = `${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`.toUpperCase();
  const attSummary = data?.attendanceSummary || {
    totalDays: 0,
    present: 0,
    absent: 0,
    late: 0,
    leave: 0,
    percentage: 0,
    recentRecords: []
  };
  const feeSummary = data?.feeSummary || {
    totalBilled: 0,
    totalPaid: 0,
    totalPending: 0,
    overdueCount: 0,
    installments: [],
    recentPayments: []
  };
  const examResults = data?.examResults || [];
  const transport = data?.transport;
  const documents = data?.documents || [];
  const promotions = data?.promotions || [];
  const transfers = data?.transfers || [];
  const guardians = data?.guardians || [];

  const attPageSize = 8;
  const attTotalPages = Math.max(1, Math.ceil((attSummary.recentRecords || []).length / attPageSize));
  const visibleAttRecords = (attSummary.recentRecords || []).slice(
    (attPage - 1) * attPageSize,
    attPage * attPageSize
  );

  const tabs = [
    { id: 'overview', label: 'Overview & Guardians' },
    { id: 'attendance', label: `Attendance (${attSummary.totalDays})` },
    { id: 'fees', label: 'Fees & Payments' },
    { id: 'academics', label: 'Academics & History' },
    { id: 'documents', label: `Documents (${documents.length})` }
  ];

  return (
    <div className="space-y-6">
      {/* Profile Hero Header */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <Link to="/students" className="mt-1">
              <Button size="icon" variant="outline" title="Back to students">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>

            <div className="relative">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-primary/20 bg-primary/10 text-lg font-bold text-primary">
                {photoSrc ? (
                  <img src={photoSrc} alt={student.firstName} className="h-full w-full object-cover" />
                ) : (
                  initials || 'S'
                )}
              </div>
              {canUpdate && (
                <>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoUpload}
                  />
                  <button
                    type="button"
                    title="Upload student photo"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border bg-background text-foreground shadow-sm hover:bg-muted"
                  >
                    <Camera className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">
                  {student.firstName} {student.middleName ? `${student.middleName} ` : ''}
                  {student.lastName}
                </h1>
                <Badge variant={STATUS_BADGE[student.status] || 'secondary'} className="capitalize">
                  {student.status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>
                  Adm No: <strong className="font-mono text-foreground">{student.admissionNumber}</strong>
                </span>
                <span>
                  Class: <strong className="text-foreground">{student.currentClassId?.name || '—'} - {student.currentSectionId?.name || '—'}</strong>
                </span>
                <span>
                  Roll No: <strong className="text-foreground">{student.rollNumber ?? '—'}</strong>
                </span>
                <span>Session: {student.currentSessionId?.name || '—'}</span>
                {transport && (
                  <span className="inline-flex items-center gap-1 text-primary">
                    <Bus className="h-3.5 w-3.5" />
                    {transport.routeId?.name} ({transport.stopId?.stopName})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canUpdate && (
              <Button variant="outline" size="sm" onClick={openEditProfile}>
                <Edit3 className="h-3.5 w-3.5" />
                Edit Profile
              </Button>
            )}
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => downloadIdCard('classic')}>
                <CreditCard className="h-3.5 w-3.5" />
                ID Card
              </Button>
            )}
            {canUpdate && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  promoteForm.reset({
                    toSessionId: student.currentSessionId?._id || sessions?.[0]?._id || '',
                    toClassId: student.currentClassId?._id || '',
                    toSectionId: student.currentSectionId?._id || '',
                    promotionType: 'promoted'
                  });
                  setPromoteOpen(true);
                }}
              >
                <ArrowUpCircle className="h-3.5 w-3.5" />
                Promote
              </Button>
            )}
            {canUpdate && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  transferForm.reset({
                    transferType: 'internal_section',
                    toClassId: student.currentClassId?._id || '',
                    toSectionId: student.currentSectionId?._id || ''
                  });
                  setTransferOpen(true);
                }}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Transfer
              </Button>
            )}
            {canDelete && (
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => setArchiveOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Archive
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Attendance Rate</p>
              <p className="mt-1 text-2xl font-semibold">{attSummary.percentage}%</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {attSummary.present + attSummary.late} present / {attSummary.totalDays} days
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <CalendarCheck2 className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Fees Paid</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {formatInr(feeSummary.totalPaid)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Out of {formatInr(feeSummary.totalBilled)} billed
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <IndianRupee className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pending Dues</p>
              <p
                className={`mt-1 text-2xl font-semibold ${
                  feeSummary.totalPending > 0 ? 'text-amber-600 dark:text-amber-400' : ''
                }`}
              >
                {formatInr(feeSummary.totalPending)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {feeSummary.overdueCount > 0
                  ? `${feeSummary.overdueCount} overdue installment(s)`
                  : 'All dues up to date'}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Wallet className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Latest Exam Score</p>
              <p className="mt-1 text-2xl font-semibold">
                {examResults[0] ? `${examResults[0].percentage}%` : '—'}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {examResults[0]
                  ? `${examResults[0].examinationId?.name || 'Exam'} · Grade ${examResults[0].overallGrade || '—'}`
                  : 'No exam results yet'}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Award className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1 border-b pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview & Guardians */}
      {activeTab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-4 w-4 text-primary" />
                Personal &amp; Admission Details
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-muted-foreground">Date of Birth</span>
                <p className="mt-0.5 font-medium">{new Date(student.dob).toLocaleDateString('en-IN')}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Gender / Blood Group</span>
                <p className="mt-0.5 font-medium capitalize">
                  {student.gender} · {student.bloodGroup || '—'}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Admission Date</span>
                <p className="mt-0.5 font-medium">
                  {student.admissionDate ? new Date(student.admissionDate).toLocaleDateString('en-IN') : '—'}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Previous School</span>
                <p className="mt-0.5 font-medium">{student.previousSchool || '—'}</p>
              </div>
              <div className="col-span-2 border-t pt-3">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" /> Residential Address
                </span>
                <p className="mt-1 font-medium">
                  {[student.address, student.city, student.state, student.pinCode]
                    .filter(Boolean)
                    .join(', ') || 'No address recorded'}
                </p>
              </div>
              <div className="col-span-2 grid gap-3 border-t pt-3 sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Medical Notes</span>
                  <p className="mt-0.5 font-medium">{student.medicalNotes || 'None'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Emergency Notes</span>
                  <p className="mt-0.5 font-medium">{student.emergencyNotes || 'None'}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Guardians &amp; Parent Portal ({guardians.length})</CardTitle>
                <CardDescription>Contacts linked to this student</CardDescription>
              </div>
              {canUpdate && (
                <Button size="sm" variant="outline" onClick={openAddGuardian}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Guardian
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {guardians.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No guardians linked yet.</p>
              ) : (
                guardians.map((g) => {
                  const guardian = g.guardianId || {};
                  return (
                    <div key={g._id} className="rounded-lg border p-3.5 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold">{guardian.primaryGuardianName}</span>
                            <Badge variant="secondary">{g.relationship}</Badge>
                            {g.isPrimary && <Badge variant="success">Primary</Badge>}
                          </div>
                          {(guardian.fatherName || guardian.motherName) && (
                            <p className="mt-1 text-muted-foreground">
                              {guardian.fatherName ? `Father: ${guardian.fatherName}` : ''}
                              {guardian.fatherName && guardian.motherName ? ' · ' : ''}
                              {guardian.motherName ? `Mother: ${guardian.motherName}` : ''}
                            </p>
                          )}
                        </div>
                        {canUpdate && (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Edit guardian"
                              onClick={() => openEditGuardian(g)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Unlink guardian"
                              className="text-destructive"
                              onClick={() => unlinkGuardianMutation.mutate(guardian._id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3" /> {guardian.phone || '—'}
                        </span>
                        {guardian.email && (
                          <span className="flex items-center gap-1">
                            <Mail className="h-3 w-3" /> {guardian.email}
                          </span>
                        )}
                        {guardian.occupation && <span>Occupation: {guardian.occupation}</span>}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t pt-2">
                        {guardian.userId ? (
                          <Badge variant="success" className="gap-1">
                            <ShieldCheck className="h-3 w-3" /> Parent Portal Active
                          </Badge>
                        ) : canCreateUsers ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              portalForm.reset({ email: guardian.email || '', password: '' });
                              setPortalGuardian(guardian);
                            }}
                          >
                            Enable Parent Portal Login
                          </Button>
                        ) : (
                          <span className="text-muted-foreground">Portal not enabled</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Attendance */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Card><CardContent className="p-3 text-xs"><span className="text-muted-foreground">Present</span><p className="mt-1 text-lg font-semibold text-emerald-600">{attSummary.present}</p></CardContent></Card>
            <Card><CardContent className="p-3 text-xs"><span className="text-muted-foreground">Absent</span><p className="mt-1 text-lg font-semibold text-rose-600">{attSummary.absent}</p></CardContent></Card>
            <Card><CardContent className="p-3 text-xs"><span className="text-muted-foreground">Late</span><p className="mt-1 text-lg font-semibold text-amber-600">{attSummary.late}</p></CardContent></Card>
            <Card><CardContent className="p-3 text-xs"><span className="text-muted-foreground">Leave</span><p className="mt-1 text-lg font-semibold">{attSummary.leave}</p></CardContent></Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Attendance Log</CardTitle>
              <CardDescription>Latest daily attendance records for this student</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {visibleAttRecords.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No attendance records marked yet.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {visibleAttRecords.map((rec) => (
                          <tr key={rec._id}>
                            <td className="px-4 py-2.5 font-medium">
                              {new Date(rec.date).toLocaleDateString('en-IN')}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant={ATTENDANCE_BADGE[rec.status] || 'secondary'} className="capitalize">
                                {rec.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground">{rec.remarks || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={attPage}
                    totalPages={attTotalPages}
                    totalItems={(attSummary.recentRecords || []).length}
                    pageSize={attPageSize}
                    onPageChange={setAttPage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 3: Fees & Payments */}
      {activeTab === 'fees' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Fee Installments</CardTitle>
                <CardDescription>Assigned fee schedule and remaining balances</CardDescription>
              </div>
              <Link to="/fees" className="text-xs font-medium text-primary hover:underline">
                Collect Fee →
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {feeSummary.installments.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No fee installments assigned yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Installment</th>
                        <th className="px-4 py-2.5">Due Date</th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                        <th className="px-4 py-2.5 text-right">Paid</th>
                        <th className="px-4 py-2.5 text-right">Balance</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {feeSummary.installments.map((inst) => (
                        <tr key={inst._id}>
                          <td className="px-4 py-2.5">
                            <p className="font-medium">{inst.title}</p>
                            <p className="text-[11px] text-muted-foreground">{inst.feeCategoryId?.name}</p>
                          </td>
                          <td className="px-4 py-2.5">{new Date(inst.dueDate).toLocaleDateString('en-IN')}</td>
                          <td className="px-4 py-2.5 text-right">{formatInr(inst.amount)}</td>
                          <td className="px-4 py-2.5 text-right text-emerald-600">{formatInr(inst.paidAmount)}</td>
                          <td className="px-4 py-2.5 text-right font-medium">{formatInr(inst.balanceAmount)}</td>
                          <td className="px-4 py-2.5">
                            <Badge variant={inst.status === 'paid' ? 'success' : inst.status === 'partial' ? 'warning' : 'secondary'} className="capitalize">
                              {inst.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">Recent Payments</CardTitle>
              <CardDescription>Completed &amp; reversed fee receipts</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {feeSummary.recentPayments.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No payments recorded yet.</p>
              ) : (
                feeSummary.recentPayments.map((pay) => (
                  <div key={pay._id} className="flex items-center justify-between rounded-lg border p-3 text-xs">
                    <div>
                      <p className="font-medium">{formatInr(pay.amount)}</p>
                      <p className="text-[11px] uppercase text-muted-foreground">
                        {pay.paymentMethod} · {new Date(pay.paymentDate).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <Badge variant={pay.status === 'completed' ? 'success' : 'destructive'} className="capitalize">
                      {pay.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 4: Academics & History */}
      {activeTab === 'academics' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Examination Results</CardTitle>
              <CardDescription>Subject marks and overall performance</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {examResults.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">No examination results recorded yet.</p>
              ) : (
                examResults.map((res) => (
                  <div key={res._id} className="rounded-lg border p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{res.examinationId?.name || 'Examination'}</p>
                        <p className="text-muted-foreground">
                          Total: {res.totalObtainedMarks} / {res.totalMaxMarks} ({res.percentage}%)
                        </p>
                      </div>
                      <Badge variant="default">Grade {res.overallGrade || '—'}</Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(res.subjectMarks || []).map((sm, idx) => (
                        <span key={idx} className="rounded-md border bg-muted/40 px-2.5 py-1">
                          <strong>{sm.subjectId?.name || 'Subject'}:</strong>{' '}
                          {sm.isAbsent ? 'AB' : `${sm.obtainedMarks}/${sm.maxMarks}`}{' '}
                          {sm.grade ? `(${sm.grade})` : ''}
                        </span>
                      ))}
                    </div>
                    {res.teacherComment && (
                      <p className="mt-2 text-muted-foreground">Teacher Remark: {res.teacherComment}</p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Promotion History</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {promotions.length === 0 ? (
                  <p className="py-4 text-center text-muted-foreground">No promotions recorded yet.</p>
                ) : (
                  promotions.map((p) => (
                    <div key={p._id} className="flex items-center justify-between rounded-md border p-3">
                      <div>
                        <p className="font-medium">
                          {p.fromClassId?.name} ({p.fromSectionId?.name}) → {p.toClassId?.name} ({p.toSectionId?.name})
                        </p>
                        <p className="text-muted-foreground">
                          {p.fromSessionId?.name} → {p.toSessionId?.name} ·{' '}
                          {p.promotedAt ? new Date(p.promotedAt).toLocaleDateString('en-IN') : ''}
                        </p>
                      </div>
                      <Badge className="capitalize">{p.promotionType}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Transfer History</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {transfers.length === 0 ? (
                  <p className="py-4 text-center text-muted-foreground">No transfers recorded.</p>
                ) : (
                  transfers.map((t) => (
                    <div key={t._id} className="flex items-center justify-between rounded-md border p-3">
                      <div>
                        <p className="font-medium capitalize">{t.transferType?.replace('_', ' ')}</p>
                        <p className="text-muted-foreground">
                          {t.fromClassId?.name} → {t.toClassId?.name || 'External TC'}{' '}
                          {t.tcNumber ? `· TC #${t.tcNumber}` : ''}
                        </p>
                        {t.reason && <p className="text-muted-foreground">{t.reason}</p>}
                      </div>
                      <span className="text-muted-foreground">
                        {t.effectiveDate ? new Date(t.effectiveDate).toLocaleDateString('en-IN') : ''}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Tab 5: Documents */}
      {activeTab === 'documents' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Student Documents</CardTitle>
              <CardDescription>Birth certificates, ID proofs, and transfer certificates</CardDescription>
            </div>
            {canUpdate && (
              <Button size="sm" onClick={() => setDocOpen(true)}>
                <Upload className="h-3.5 w-3.5" />
                Upload Document
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-2.5">
            {documents.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">No documents uploaded yet.</p>
            ) : (
              documents.map((doc) => (
                <div key={doc._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium">{doc.title}</p>
                      <p className="capitalize text-muted-foreground">
                        {doc.documentType?.replace('_', ' ')} · {doc.fileId?.originalName}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadDocument(doc._id, doc.fileId?.originalName || doc.title)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                    {canUpdate && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => deleteDocMutation.mutate(doc._id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Edit Student Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Student Profile" maxWidth="max-w-3xl">
        <form onSubmit={editForm.handleSubmit(onUpdateStudent)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Label>Admission Number *</Label><Input {...editForm.register('admissionNumber', { required: true })} /></div>
            <div><Label>First Name *</Label><Input {...editForm.register('firstName', { required: true })} /></div>
            <div><Label>Middle Name</Label><Input {...editForm.register('middleName')} /></div>
            <div><Label>Last Name</Label><Input {...editForm.register('lastName')} /></div>
            <div><Label>Date of Birth *</Label><Input type="date" {...editForm.register('dob', { required: true })} /></div>
            <div>
              <Label>Gender</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('gender')}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div><Label>Blood Group</Label><Input {...editForm.register('bloodGroup')} /></div>
            <div><Label>Admission Date</Label><Input type="date" {...editForm.register('admissionDate')} /></div>
            <div>
              <Label>Status</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('status')}>
                <option value="active">Active</option>
                <option value="promoted">Promoted</option>
                <option value="transferred">Transferred</option>
                <option value="graduated">Graduated</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-4">
            <div>
              <Label>Session</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('currentSessionId', { required: true })}>
                {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Class</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('currentClassId', { required: true })}>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Section</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('currentSectionId', { required: true })}>
                {(sections || []).filter((s) => !editClassId || s.classId?._id === editClassId).map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div><Label>Roll Number</Label><Input type="number" {...editForm.register('rollNumber')} /></div>
          </div>

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-3">
            <div className="sm:col-span-2"><Label>Address</Label><Input {...editForm.register('address')} /></div>
            <div><Label>Previous School</Label><Input {...editForm.register('previousSchool')} /></div>
            <div><Label>City</Label><Input {...editForm.register('city')} /></div>
            <div><Label>State</Label><Input {...editForm.register('state')} /></div>
            <div><Label>PIN Code</Label><Input {...editForm.register('pinCode')} /></div>
            <div><Label>Medical Notes</Label><Input {...editForm.register('medicalNotes')} /></div>
            <div className="sm:col-span-2"><Label>Emergency Notes</Label><Input {...editForm.register('emergencyNotes')} /></div>
          </div>

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" loading={editForm.formState.isSubmitting}>Save Profile</Button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Guardian Modal */}
      <Modal
        open={guardianModal.open}
        onClose={() => setGuardianModal({ open: false, editing: null })}
        title={guardianModal.editing ? 'Edit Guardian' : 'Add Guardian'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={guardianForm.handleSubmit(onSaveGuardian)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Primary Guardian Name *</Label><Input {...guardianForm.register('primaryGuardianName', { required: true })} /></div>
            <div><Label>Relationship *</Label><Input {...guardianForm.register('relationship', { required: true })} /></div>
            <div><Label>Phone *</Label><Input {...guardianForm.register('phone', { required: true })} /></div>
            <div><Label>Alternate Phone</Label><Input {...guardianForm.register('alternatePhone')} /></div>
            <div><Label>Email</Label><Input type="email" {...guardianForm.register('email')} /></div>
            <div><Label>Occupation</Label><Input {...guardianForm.register('occupation')} /></div>
            <div><Label>Father Name</Label><Input {...guardianForm.register('fatherName')} /></div>
            <div><Label>Mother Name</Label><Input {...guardianForm.register('motherName')} /></div>
            <div><Label>Emergency Contact</Label><Input {...guardianForm.register('emergencyContact')} /></div>
            <div><Label>Address</Label><Input {...guardianForm.register('address')} /></div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" {...guardianForm.register('isPrimary')} />
            Primary contact for notices and ID card
          </label>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => setGuardianModal({ open: false, editing: null })}>Cancel</Button>
            <Button type="submit" loading={guardianForm.formState.isSubmitting}>Save Guardian</Button>
          </div>
        </form>
      </Modal>

      {/* Promote Modal */}
      <Modal open={promoteOpen} onClose={() => setPromoteOpen(false)} title="Promote Student">
        <form onSubmit={promoteForm.handleSubmit(onPromote)} className="space-y-3">
          <div>
            <Label>Target Academic Session</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...promoteForm.register('toSessionId', { required: true })}>
              {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Target Class</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...promoteForm.register('toClassId', { required: true })}>
                <option value="">Select</option>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Target Section</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...promoteForm.register('toSectionId', { required: true })}>
                <option value="">Select</option>
                {(sections || []).filter((s) => !promoteClassId || s.classId?._id === promoteClassId).map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Outcome</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...promoteForm.register('promotionType')}>
                <option value="promoted">Promoted</option>
                <option value="detained">Detained</option>
                <option value="graduated">Graduated</option>
              </select>
            </div>
            <div><Label>New Roll Number</Label><Input type="number" {...promoteForm.register('newRollNumber')} /></div>
          </div>
          <div><Label>Remarks</Label><Input {...promoteForm.register('remarks')} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPromoteOpen(false)}>Cancel</Button>
            <Button type="submit" loading={promoteForm.formState.isSubmitting}>Confirm Promotion</Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Student Transfer / TC">
        <form onSubmit={transferForm.handleSubmit(onTransfer)} className="space-y-3">
          <div>
            <Label>Transfer Type</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...transferForm.register('transferType')}>
              <option value="internal_section">Internal Class / Section Transfer</option>
              <option value="external_tc">External Transfer Certificate (TC)</option>
            </select>
          </div>
          {transferType === 'internal_section' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>New Class</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...transferForm.register('toClassId')}>
                  {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <Label>New Section</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...transferForm.register('toSectionId')}>
                  {(sections || []).filter((s) => !transferClassId || s.classId?._id === transferClassId).map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div><Label>TC Number</Label><Input {...transferForm.register('tcNumber')} placeholder="TC-2026-001" /></div>
          )}
          <div><Label>Reason</Label><Input {...transferForm.register('reason')} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>Cancel</Button>
            <Button type="submit" loading={transferForm.formState.isSubmitting}>Process Transfer</Button>
          </div>
        </form>
      </Modal>

      {/* Enable Parent Portal Modal */}
      <Modal open={Boolean(portalGuardian)} onClose={() => setPortalGuardian(null)} title="Enable Parent Portal Access">
        <form onSubmit={portalForm.handleSubmit(onEnablePortal)} className="space-y-3">
          <div><Label>Parent Login Email *</Label><Input type="email" {...portalForm.register('email', { required: true })} /></div>
          <div><Label>Temporary Password *</Label><Input type="password" {...portalForm.register('password', { required: true, minLength: 8 })} /></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPortalGuardian(null)}>Cancel</Button>
            <Button type="submit" loading={portalForm.formState.isSubmitting}>Enable Login</Button>
          </div>
        </form>
      </Modal>

      {/* Upload Document Modal */}
      <Modal open={docOpen} onClose={() => setDocOpen(false)} title="Upload Student Document">
        <form onSubmit={docForm.handleSubmit(onUploadDocument)} className="space-y-3">
          <div>
            <Label>Document Type</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...docForm.register('documentType')}>
              <option value="birth_certificate">Birth Certificate</option>
              <option value="transfer_certificate">Transfer Certificate</option>
              <option value="id_proof">ID Proof / Aadhar</option>
              <option value="marksheet">Previous Marksheet</option>
              <option value="medical">Medical Record</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div><Label>Title *</Label><Input {...docForm.register('title', { required: true })} placeholder="Birth Certificate" /></div>
          <div><Label>File (PDF or Image) *</Label><Input type="file" accept=".pdf,image/*" {...docForm.register('file', { required: true })} /></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDocOpen(false)}>Cancel</Button>
            <Button type="submit" loading={uploadingDoc}>Upload</Button>
          </div>
        </form>
      </Modal>

      {/* Archive Confirmation Modal */}
      <Modal open={archiveOpen} onClose={() => setArchiveOpen(false)} title="Archive Student" maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Archive <strong className="text-foreground">{student.firstName} {student.lastName}</strong> (
            <span className="font-mono">{student.admissionNumber}</span>)? Their academic, attendance, and fee
            history will remain preserved.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setArchiveOpen(false)}>Cancel</Button>
            <Button type="button" variant="destructive" loading={archiveMutation.isPending} onClick={() => archiveMutation.mutate()}>
              Confirm Archive
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
