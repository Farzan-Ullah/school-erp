import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  Camera,
  Check,
  CreditCard,
  Download,
  Edit3,
  FileText,
  IndianRupee,
  Trash2,
  Upload,
  X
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
  Skeleton
} from '../../components/common/ui.jsx';

export function EmployeeProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const photoInputRef = useRef(null);

  const [salaryMonth, setSalaryMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [editOpen, setEditOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [photoSrc, setPhotoSrc] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['employee-profile', id, salaryMonth],
    queryFn: async () =>
      (await apiClient.get(`/employees/${id}/profile`, { params: { salaryMonth } })).data.data
  });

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
  const leaveForm = useForm({ defaultValues: { leaveType: 'casual', totalDays: 1 } });
  const docForm = useForm({ defaultValues: { documentType: 'id_proof' } });

  function invalidateProfile() {
    ['employee-profile', 'employees', 'accounts-overview', 'school-dashboard-overview'].forEach((key) =>
      queryClient.invalidateQueries({ queryKey: [key] })
    );
  }

  const archiveMutation = useMutation({
    mutationFn: async () => apiClient.delete(`/employees/${id}`),
    onSuccess: () => {
      invalidateProfile();
      toast.success('Employee archived');
      navigate('/employees');
    },
    onError: (err) => toast.error('Archive failed', getErrorMessage(err))
  });

  const reviewLeaveMutation = useMutation({
    mutationFn: async ({ leaveId, status }) =>
      apiClient.patch(`/employees/${id}/leaves/${leaveId}/review`, { status }),
    onSuccess: (res) => {
      invalidateProfile();
      toast.success(res.data.message);
    },
    onError: (err) => toast.error('Review failed', getErrorMessage(err))
  });

  async function downloadIdCard() {
    try {
      const res = await apiClient.get(`/employees/${id}/id-card`, { responseType: 'blob' });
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
      await apiClient.post(`/employees/${id}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      invalidateProfile();
      toast.success('Employee photo uploaded');
    } catch (err) {
      toast.error('Photo upload failed', getErrorMessage(err));
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  }

  function openEditModal() {
    if (!data?.employee) return;
    const emp = data.employee;
    editForm.reset({
      firstName: emp.firstName || '',
      lastName: emp.lastName || '',
      gender: emp.gender || 'female',
      dob: emp.dob ? new Date(emp.dob).toISOString().slice(0, 10) : '',
      phone: emp.phone || '',
      email: emp.email || '',
      address: emp.address || '',
      designation: emp.designation || '',
      department: emp.department || 'General',
      staffType: emp.staffType || 'teaching',
      qualification: emp.qualification || '',
      experienceYears: emp.experienceYears ?? 0,
      biometricCode: emp.biometricCode || '',
      employmentStatus: emp.employmentStatus || 'active'
    });
    setEditOpen(true);
  }

  async function onEditEmployee(values) {
    try {
      await apiClient.patch(`/employees/${id}`, {
        ...values,
        dob: values.dob || null,
        experienceYears: Number(values.experienceYears || 0)
      });
      invalidateProfile();
      toast.success('Employee profile updated');
      setEditOpen(false);
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    }
  }

  async function onSubmitLeave(values) {
    try {
      await apiClient.post(`/employees/${id}/leaves`, {
        ...values,
        totalDays: Number(values.totalDays || 1)
      });
      invalidateProfile();
      toast.success('Leave request submitted');
      leaveForm.reset({ leaveType: 'casual', totalDays: 1 });
      setLeaveOpen(false);
    } catch (err) {
      toast.error('Failed to submit leave', getErrorMessage(err));
    }
  }

  async function onUploadDocument(values) {
    const file = values.file?.[0];
    if (!file) {
      toast.error('Select a file to upload');
      return;
    }
    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentType', values.documentType || 'other');
      formData.append('title', values.title || file.name);
      await apiClient.post(`/employees/${id}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      invalidateProfile();
      toast.success('Document uploaded');
      docForm.reset({ documentType: 'id_proof' });
      setDocOpen(false);
    } catch (err) {
      toast.error('Upload failed', getErrorMessage(err));
    } finally {
      setUploadingDoc(false);
    }
  }

  async function downloadDocument(docId) {
    try {
      const res = await apiClient.get(`/employees/${id}/documents/${docId}/download`);
      const downloadPath = res.data.data.downloadUrl;
      const fileResp = await apiClient.get(downloadPath.replace('/api/v1', ''), { responseType: 'blob' });
      const url = window.URL.createObjectURL(fileResp.data);
      window.open(url, '_blank');
    } catch (err) {
      toast.error('Download failed', getErrorMessage(err));
    }
  }

  if (isLoading) return <Skeleton className="h-72 w-full" />;

  const emp = data?.employee;
  if (!emp) return <p className="text-sm text-muted-foreground">Employee not found.</p>;

  const att = data?.attendanceSummary || {};
  const basic = Number(emp.salaryDetails?.basic || 0);
  const allowances = Number(emp.salaryDetails?.allowances || 0);
  const deductions = Number(emp.salaryDetails?.deductions || 0);
  const netMonthly = Math.max(0, basic + allowances - deductions);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/employees">
            <Button size="icon" variant="outline"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
          <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border bg-muted font-semibold text-sm">
            {photoSrc ? (
              <img src={photoSrc} alt={emp.firstName} className="h-full w-full object-cover" />
            ) : (
              `${emp.firstName?.[0] || ''}${emp.lastName?.[0] || ''}`.toUpperCase()
            )}
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {emp.firstName} {emp.lastName}
            </h1>
            <p className="text-xs text-muted-foreground">
              Code: <span className="font-mono">{emp.employeeCode}</span> · {emp.designation} · {emp.department}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoUpload}
          />
          <Button
            variant="outline"
            onClick={() => photoInputRef.current?.click()}
            loading={uploadingPhoto}
          >
            <Camera className="h-4 w-4" />Upload Photo
          </Button>
          <Button variant="outline" onClick={downloadIdCard}>
            <CreditCard className="h-4 w-4" />Download ID Card
          </Button>
          <Button variant="outline" onClick={openEditModal}>
            <Edit3 className="h-4 w-4" />Edit Profile
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (window.confirm(`Archive employee ${emp.firstName} ${emp.lastName}?`)) {
                archiveMutation.mutate();
              }
            }}
            loading={archiveMutation.isPending}
          >
            <Trash2 className="h-4 w-4" />Archive
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Personal & Employment Information</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-xs">
            <div><span className="text-muted-foreground">Status</span><div className="mt-1"><Badge variant={emp.employmentStatus === 'active' ? 'success' : 'secondary'}>{emp.employmentStatus}</Badge></div></div>
            <div><span className="text-muted-foreground">Staff Type</span><p className="mt-1 font-medium capitalize">{emp.staffType.replace('_', ' ')}</p></div>
            <div><span className="text-muted-foreground">Phone</span><p className="mt-1 font-medium">{emp.phone}</p></div>
            <div><span className="text-muted-foreground">Email</span><p className="mt-1 font-medium">{emp.email || '—'}</p></div>
            <div><span className="text-muted-foreground">Qualification</span><p className="mt-1 font-medium">{emp.qualification || '—'}</p></div>
            <div><span className="text-muted-foreground">Experience</span><p className="mt-1 font-medium">{emp.experienceYears ?? 0} yrs</p></div>
            <div><span className="text-muted-foreground">Joining Date</span><p className="mt-1 font-medium">{emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '—'}</p></div>
            <div><span className="text-muted-foreground">Biometric Code</span><p className="mt-1 font-mono font-medium">{emp.biometricCode || '—'}</p></div>
            <div className="col-span-2"><span className="text-muted-foreground">Address</span><p className="mt-1 font-medium">{emp.address || '—'}</p></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Compensation & Attendance ({salaryMonth})</CardTitle>
            <Input
              type="month"
              className="h-8 w-36 text-xs"
              value={salaryMonth}
              onChange={(e) => setSalaryMonth(e.target.value)}
            />
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-4 gap-2 rounded-md border p-3">
              <div><span className="text-muted-foreground">Basic</span><p className="font-semibold">₹{basic.toLocaleString()}</p></div>
              <div><span className="text-muted-foreground">Allowances</span><p className="font-semibold">₹{allowances.toLocaleString()}</p></div>
              <div><span className="text-muted-foreground">Deductions</span><p className="font-semibold text-destructive">₹{deductions.toLocaleString()}</p></div>
              <div><span className="text-muted-foreground">Est. Net</span><p className="font-semibold text-emerald-600 dark:text-emerald-400">₹{netMonthly.toLocaleString()}</p></div>
            </div>
            <div className="grid grid-cols-5 gap-2 rounded-md bg-muted/40 p-3 text-center">
              <div><span className="text-muted-foreground">Present</span><p className="font-semibold">{att.presentDays || 0}</p></div>
              <div><span className="text-muted-foreground">Late</span><p className="font-semibold">{att.lateDays || 0}</p></div>
              <div><span className="text-muted-foreground">Half Day</span><p className="font-semibold">{att.halfDays || 0}</p></div>
              <div><span className="text-muted-foreground">Absent</span><p className="font-semibold text-destructive">{att.absentDays || 0}</p></div>
              <div><span className="text-muted-foreground">Hours</span><p className="font-semibold">{att.totalWorkingHours || 0}h</p></div>
            </div>
            <div className="flex justify-between">
              <Link to="/attendance/staff"><Button size="sm" variant="outline">Mark Attendance</Button></Link>
              <Link to="/accounts?tab=salaries"><Button size="sm" variant="outline"><IndianRupee className="h-3.5 w-3.5" />Manage Payroll in Accounts</Button></Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Leave Requests ({data?.leaves?.length || 0})</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setLeaveOpen(true)}>
              <CalendarPlus className="h-3.5 w-3.5" />Apply Leave
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(data?.leaves || []).length === 0 ? (
              <p className="text-muted-foreground">No leave requests recorded.</p>
            ) : (
              data.leaves.map((lv) => (
                <div key={lv._id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5">
                  <div>
                    <p className="font-medium capitalize">{lv.leaveType} Leave ({lv.totalDays} day{lv.totalDays === 1 ? '' : 's'})</p>
                    <p className="text-muted-foreground">
                      {new Date(lv.startDate).toLocaleDateString()} – {new Date(lv.endDate).toLocaleDateString()} · {lv.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={lv.status === 'approved' ? 'success' : lv.status === 'rejected' ? 'destructive' : 'warning'}>
                      {lv.status}
                    </Badge>
                    {lv.status === 'pending' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => reviewLeaveMutation.mutate({ leaveId: lv._id, status: 'approved' })}>
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => reviewLeaveMutation.mutate({ leaveId: lv._id, status: 'rejected' })}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Documents ({data?.documents?.length || 0})</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setDocOpen(true)}>
              <Upload className="h-3.5 w-3.5" />Upload Document
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(data?.documents || []).length === 0 ? (
              <p className="text-muted-foreground">No documents uploaded yet.</p>
            ) : (
              data.documents.map((d) => (
                <div key={d._id} className="flex items-center justify-between rounded-md border p-2.5">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="font-medium">{d.title}</p>
                      <p className="text-[11px] capitalize text-muted-foreground">{d.documentType?.replace('_', ' ')}</p>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => downloadDocument(d._id)}>
                    <Download className="h-3.5 w-3.5" />Download
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Salary Payment History ({data?.salaries?.length || 0})</CardTitle></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Month</th>
                  <th className="px-4 py-2">LOP / Ded</th>
                  <th className="px-4 py-2">Net Salary</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(data?.salaries || []).length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-4 text-center text-muted-foreground">No payroll records yet.</td></tr>
                ) : (
                  data.salaries.map((s) => (
                    <tr key={s._id}>
                      <td className="px-4 py-2 font-mono">{s.salaryMonth}</td>
                      <td className="px-4 py-2">₹{(s.deductions || 0).toLocaleString()} {s.attendanceDeduction > 0 ? `(LOP ₹${s.attendanceDeduction})` : ''}</td>
                      <td className="px-4 py-2 font-semibold">₹{(s.netSalary || 0).toLocaleString()}</td>
                      <td className="px-4 py-2"><Badge variant={s.status === 'paid' ? 'success' : s.status === 'pending' ? 'warning' : 'secondary'}>{s.status}</Badge></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Academic Assignments ({data?.assignments?.length || 0})</CardTitle>
            <Link to="/academics/timetable" className="text-xs font-medium text-primary hover:underline">
              Timetable →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(data?.classTeacherSections || []).length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5 rounded-md border bg-muted/30 p-2">
                <span className="text-muted-foreground">Class Teacher of:</span>
                {data.classTeacherSections.map((sec) => (
                  <Badge key={sec._id} variant="success">
                    {sec.classId?.name} - {sec.name}
                  </Badge>
                ))}
              </div>
            )}
            {(data?.assignments || []).length === 0 ? (
              <p className="text-muted-foreground">No class/subject assignments yet.</p>
            ) : (
              data.assignments.map((a) => (
                <div key={a._id} className="flex items-center justify-between rounded-md border p-2.5">
                  <div>
                    <p className="font-medium">
                      {a.classId?.name} - {a.sectionId?.name} · {a.subjectId?.name || 'Class Teacher Only'}
                    </p>
                    {a.academicSessionId?.name && (
                      <p className="text-[11px] text-muted-foreground">Session {a.academicSessionId.name}</p>
                    )}
                  </div>
                  <Badge variant={a.isClassTeacher ? 'success' : 'secondary'}>
                    {a.isClassTeacher ? 'Class Teacher' : 'Subject'}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly Teaching Timetable */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            Weekly Teaching Timetable ({data?.timetableSlots?.length || 0} periods/week)
          </CardTitle>
          <Link to="/academics/timetable">
            <Button size="sm" variant="outline">Manage Timetable</Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {(data?.timetableSlots || []).length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              No timetable periods scheduled for this teacher yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Day</th>
                    <th className="px-4 py-2.5">Period &amp; Timing</th>
                    <th className="px-4 py-2.5">Class / Section</th>
                    <th className="px-4 py-2.5">Subject</th>
                    <th className="px-4 py-2.5">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.timetableSlots.map((slot) => {
                    const dayNames = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
                    return (
                      <tr key={slot._id} className="hover:bg-muted/20">
                        <td className="px-4 py-2.5 font-medium">{dayNames[slot.dayOfWeek] || `Day ${slot.dayOfWeek}`}</td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium">{slot.periodId?.name || 'Period'}</span>{' '}
                          <span className="font-mono text-muted-foreground">
                            ({slot.periodId?.startTime}–{slot.periodId?.endTime})
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-medium">
                          {slot.classId?.name} - {slot.sectionId?.name}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant="secondary">{slot.subjectId?.name}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">{slot.room || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Employee Profile" maxWidth="max-w-2xl">
        <form onSubmit={editForm.handleSubmit(onEditEmployee)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>First Name</Label><Input {...editForm.register('firstName', { required: true })} /></div>
            <div><Label>Last Name</Label><Input {...editForm.register('lastName')} /></div>
            <div>
              <Label>Staff Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('staffType')}>
                <option value="teaching">Teaching</option>
                <option value="non_teaching">Non-Teaching</option>
              </select>
            </div>
            <div>
              <Label>Employment Status</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('employmentStatus')}>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>
            <div><Label>Designation</Label><Input {...editForm.register('designation', { required: true })} /></div>
            <div><Label>Department</Label><Input {...editForm.register('department')} /></div>
            <div><Label>Phone</Label><Input {...editForm.register('phone', { required: true })} /></div>
            <div><Label>Email</Label><Input type="email" {...editForm.register('email')} /></div>
            <div><Label>Gender</Label><select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...editForm.register('gender')}><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></div>
            <div><Label>Date of Birth</Label><Input type="date" {...editForm.register('dob')} /></div>
            <div><Label>Qualification</Label><Input {...editForm.register('qualification')} /></div>
            <div><Label>Experience (Years)</Label><Input type="number" min="0" {...editForm.register('experienceYears')} /></div>
            <div><Label>Biometric Code</Label><Input {...editForm.register('biometricCode')} /></div>
            <div><Label>Address</Label><Input {...editForm.register('address')} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" loading={editForm.formState.isSubmitting}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} title="Submit Leave Request">
        <form onSubmit={leaveForm.handleSubmit(onSubmitLeave)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Leave Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...leaveForm.register('leaveType')}>
                <option value="casual">Casual</option>
                <option value="sick">Sick</option>
                <option value="earned">Earned</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <div><Label>Total Days</Label><Input type="number" step="0.5" min="0.5" {...leaveForm.register('totalDays', { required: true })} /></div>
            <div><Label>Start Date</Label><Input type="date" {...leaveForm.register('startDate', { required: true })} /></div>
            <div><Label>End Date</Label><Input type="date" {...leaveForm.register('endDate', { required: true })} /></div>
          </div>
          <div><Label>Reason</Label><Input {...leaveForm.register('reason', { required: true })} placeholder="Medical / personal reason" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setLeaveOpen(false)}>Cancel</Button>
            <Button type="submit" loading={leaveForm.formState.isSubmitting}>Submit Leave</Button>
          </div>
        </form>
      </Modal>

      <Modal open={docOpen} onClose={() => setDocOpen(false)} title="Upload Employee Document">
        <form onSubmit={docForm.handleSubmit(onUploadDocument)} className="space-y-3">
          <div>
            <Label>Document Type</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...docForm.register('documentType')}>
              <option value="id_proof">ID Proof</option>
              <option value="resume">Resume / CV</option>
              <option value="qualification">Qualification Certificate</option>
              <option value="appointment_letter">Appointment Letter</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div><Label>Title</Label><Input {...docForm.register('title')} placeholder="B.Ed Certificate" /></div>
          <div><Label>File</Label><Input type="file" {...docForm.register('file', { required: true })} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDocOpen(false)}>Cancel</Button>
            <Button type="submit" loading={uploadingDoc}>Upload</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
