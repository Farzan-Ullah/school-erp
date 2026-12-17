import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  BookCheck,
  CreditCard,
  Edit3,
  Eye,
  IndianRupee,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, Skeleton } from '../../components/common/ui.jsx';

export function EmployeesPage() {
  const [tab, setTab] = useState('directory');
  const [search, setSearch] = useState('');
  const [staffTypeFilter, setStaffTypeFilter] = useState('');
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [bulkCardOpen, setBulkCardOpen] = useState(false);
  const [bulkTemplate, setBulkTemplate] = useState('classic');
  const [generatingBulkCards, setGeneratingBulkCards] = useState(false);

  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: employeesResp, isLoading } = useQuery({
    queryKey: ['employees', search, staffTypeFilter],
    queryFn: async () =>
      (
        await apiClient.get('/employees', {
          params: {
            search: search || undefined,
            staffType: staffTypeFilter || undefined,
            limit: 100
          }
        })
      ).data
  });

  const { data: assignments } = useQuery({
    queryKey: ['teacher-assignments'],
    queryFn: async () => (await apiClient.get('/teachers/assignments')).data.data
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

  const staffForm = useForm({
    defaultValues: {
      gender: 'female',
      staffType: 'teaching',
      department: 'General',
      experienceYears: 0,
      basic: 0,
      allowances: 0,
      deductions: 0
    }
  });
  const assignForm = useForm({ defaultValues: { isClassTeacher: false } });
  const selectedClassId = assignForm.watch('classId');

  function invalidateEmployees() {
    ['employees', 'accounts-overview', 'school-dashboard-overview'].forEach((key) =>
      queryClient.invalidateQueries({ queryKey: [key] })
    );
  }

  const removeAssignment = useMutation({
    mutationFn: async (id) => apiClient.delete(`/teachers/assignments/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      toast.success('Assignment removed');
    }
  });

  const deleteEmployeeMutation = useMutation({
    mutationFn: async (empId) => apiClient.delete(`/employees/${empId}`),
    onSuccess: () => {
      invalidateEmployees();
      toast.success('Employee archived');
    },
    onError: (err) => toast.error('Archive failed', getErrorMessage(err))
  });

  const seedTeachersMutation = useMutation({
    mutationFn: async () => apiClient.post('/teachers/seed-defaults', { count: 20 }),
    onSuccess: (res) => {
      invalidateEmployees();
      toast.success('Teachers seeded', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  function openCreateModal() {
    setEditingEmployee(null);
    staffForm.reset({
      employeeCode: '',
      staffType: 'teaching',
      firstName: '',
      lastName: '',
      gender: 'female',
      phone: '',
      email: '',
      designation: '',
      department: 'General',
      qualification: '',
      experienceYears: 0,
      biometricCode: '',
      address: '',
      employmentStatus: 'active',
      basic: 0,
      allowances: 0,
      deductions: 0,
      bankAccount: ''
    });
    setStaffModalOpen(true);
  }

  function openEditModal(emp) {
    setEditingEmployee(emp);
    staffForm.reset({
      employeeCode: emp.employeeCode || '',
      staffType: emp.staffType || 'teaching',
      firstName: emp.firstName || '',
      lastName: emp.lastName || '',
      gender: emp.gender || 'female',
      phone: emp.phone || '',
      email: emp.email || '',
      designation: emp.designation || '',
      department: emp.department || 'General',
      qualification: emp.qualification || '',
      experienceYears: emp.experienceYears ?? 0,
      biometricCode: emp.biometricCode || '',
      address: emp.address || '',
      employmentStatus: emp.employmentStatus || 'active',
      basic: emp.salaryDetails?.basic || 0,
      allowances: emp.salaryDetails?.allowances || 0,
      deductions: emp.salaryDetails?.deductions || 0,
      bankAccount: emp.salaryDetails?.bankAccount || ''
    });
    setStaffModalOpen(true);
  }

  async function onSubmitEmployee(values) {
    try {
      const { basic, allowances, deductions, bankAccount, ...rest } = values;
      const payload = {
        ...rest,
        experienceYears: Number(rest.experienceYears || 0),
        salaryDetails: {
          basic: Number(basic || 0),
          allowances: Number(allowances || 0),
          deductions: Number(deductions || 0),
          bankAccount: bankAccount || ''
        }
      };

      if (editingEmployee) {
        await apiClient.patch(`/employees/${editingEmployee._id}`, payload);
        toast.success('Employee updated');
      } else {
        await apiClient.post('/employees', payload);
        toast.success('Employee added');
      }

      invalidateEmployees();
      setStaffModalOpen(false);
      setEditingEmployee(null);
    } catch (err) {
      toast.error(editingEmployee ? 'Failed to update employee' : 'Failed to add employee', getErrorMessage(err));
    }
  }

  async function onCreateAssignment(values) {
    try {
      await apiClient.post('/teachers/assignments', {
        ...values,
        subjectId: values.subjectId || null,
        isClassTeacher: Boolean(values.isClassTeacher)
      });
      queryClient.invalidateQueries({ queryKey: ['teacher-assignments'] });
      toast.success('Teacher assigned');
      assignForm.reset();
      setAssignModalOpen(false);
    } catch (err) {
      toast.error('Failed to assign teacher', getErrorMessage(err));
    }
  }

  async function downloadSingleIdCard(empId) {
    try {
      const res = await apiClient.get(`/employees/${empId}/id-card`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      window.open(url, '_blank');
    } catch (err) {
      toast.error('ID Card failed', getErrorMessage(err));
    }
  }

  async function generateBulkIdCards() {
    setGeneratingBulkCards(true);
    try {
      const res = await apiClient.post('/employees/id-cards/bulk-generate', {
        staffType: staffTypeFilter || undefined,
        template: bulkTemplate
      });
      const signedPath = res.data.data.downloadUrl.replace('/api/v1', '');
      const pdfRes = await apiClient.get(signedPath, { responseType: 'blob' });
      const url = window.URL.createObjectURL(pdfRes.data);
      window.open(url, '_blank');
      toast.success(res.data.message);
      setBulkCardOpen(false);
    } catch (err) {
      toast.error('Bulk ID Card generation failed', getErrorMessage(err));
    } finally {
      setGeneratingBulkCards(false);
    }
  }

  const employees = employeesResp?.data || [];
  const teachers = employees.filter((e) => e.staffType === 'teaching');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Teachers & Staff ({employeesResp?.meta?.total ?? employees.length})
          </h1>
          <p className="text-xs text-muted-foreground">Manage staff profiles, CRUD, ID cards, and teacher assignments.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/accounts?tab=salaries">
            <Button variant="outline">
              <IndianRupee className="h-4 w-4" />
              Salaries in Accounts
            </Button>
          </Link>
          <Button variant="outline" onClick={() => setBulkCardOpen(true)}>
            <CreditCard className="h-4 w-4" />
            Bulk Staff ID Cards
          </Button>
          <Button
            variant="outline"
            onClick={() => seedTeachersMutation.mutate()}
            loading={seedTeachersMutation.isPending}
          >
            <Sparkles className="h-4 w-4" />
            Seed Teachers (Up to 20)
          </Button>
          <Button variant="outline" onClick={() => setAssignModalOpen(true)}>
            <BookCheck className="h-4 w-4" />
            Assign Teacher
          </Button>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>
      </div>

      <div className="flex gap-2 border-b pb-2">
        <Button size="sm" variant={tab === 'directory' ? 'default' : 'ghost'} onClick={() => setTab('directory')}>
          Staff Directory ({employees.length})
        </Button>
        <Button size="sm" variant={tab === 'assignments' ? 'default' : 'ghost'} onClick={() => setTab('assignments')}>
          Teacher Assignments ({assignments?.length || 0})
        </Button>
      </div>

      {tab === 'directory' && (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative max-w-xs flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name, code, phone..."
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={staffTypeFilter}
              onChange={(e) => setStaffTypeFilter(e.target.value)}
            >
              <option value="">All Staff Types</option>
              <option value="teaching">Teaching Staff</option>
              <option value="non_teaching">Non-Teaching Staff</option>
            </select>
          </div>

          {isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : employees.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No employees yet"
              description="Add teaching and non-teaching staff members."
              action={<Button size="sm" onClick={openCreateModal}>Add Employee</Button>}
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Designation</th>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {employees.map((e) => (
                        <tr key={e._id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 font-mono text-xs">{e.employeeCode}</td>
                          <td className="px-4 py-3 font-medium">
                            <Link to={`/employees/${e._id}`} className="hover:underline">
                              {e.firstName} {e.lastName}
                            </Link>
                            <p className="text-xs font-normal text-muted-foreground">{e.email}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {e.designation}
                            <p className="text-[11px] capitalize text-muted-foreground">{e.staffType.replace('_', ' ')}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">{e.department}</td>
                          <td className="px-4 py-3 text-xs">{e.phone}</td>
                          <td className="px-4 py-3">
                            <Badge variant={e.employmentStatus === 'active' ? 'success' : 'secondary'}>
                              {e.employmentStatus}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Link to={`/employees/${e._id}`}>
                                <Button size="sm" variant="outline" title="View Profile">
                                  <Eye className="h-3.5 w-3.5" /> Profile
                                </Button>
                              </Link>
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Download ID Card"
                                onClick={() => downloadSingleIdCard(e._id)}
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Edit Employee"
                                onClick={() => openEditModal(e)}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Archive Employee"
                                onClick={() => {
                                  if (window.confirm(`Archive employee ${e.firstName} ${e.lastName} (${e.employeeCode})?`)) {
                                    deleteEmployeeMutation.mutate(e._id);
                                  }
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-destructive" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {tab === 'assignments' && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Class / Section</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(assignments || []).map((a) => (
                    <tr key={a._id}>
                      <td className="px-4 py-3 font-medium">
                        {a.teacherId?.firstName} {a.teacherId?.lastName} ({a.teacherId?.employeeCode})
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {a.classId?.name} - {a.sectionId?.name}
                      </td>
                      <td className="px-4 py-3 text-xs">{a.subjectId?.name || 'Class Teacher Only'}</td>
                      <td className="px-4 py-3">
                        {a.isClassTeacher ? <Badge variant="success">Class Teacher</Badge> : <Badge variant="secondary">Subject Teacher</Badge>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => removeAssignment.mutate(a._id)}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Modal
        open={staffModalOpen}
        onClose={() => {
          setStaffModalOpen(false);
          setEditingEmployee(null);
        }}
        title={editingEmployee ? `Edit Employee (${editingEmployee.employeeCode})` : 'Register Employee'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={staffForm.handleSubmit(onSubmitEmployee)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Employee Code</Label>
              <Input
                {...staffForm.register('employeeCode', { required: true })}
                placeholder="EMP001"
                disabled={Boolean(editingEmployee)}
              />
            </div>
            <div>
              <Label>Staff Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...staffForm.register('staffType')}>
                <option value="teaching">Teaching</option>
                <option value="non_teaching">Non-Teaching</option>
              </select>
            </div>
            <div><Label>First Name</Label><Input {...staffForm.register('firstName', { required: true })} /></div>
            <div><Label>Last Name</Label><Input {...staffForm.register('lastName')} /></div>
            <div>
              <Label>Gender</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...staffForm.register('gender')}>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div><Label>Phone</Label><Input {...staffForm.register('phone', { required: true })} /></div>
            <div><Label>Email</Label><Input type="email" {...staffForm.register('email')} /></div>
            <div><Label>Designation</Label><Input {...staffForm.register('designation', { required: true })} placeholder="Primary Teacher" /></div>
            <div><Label>Department</Label><Input {...staffForm.register('department')} placeholder="Mathematics / General" /></div>
            <div><Label>Qualification</Label><Input {...staffForm.register('qualification')} placeholder="B.Ed, M.Sc" /></div>
            <div><Label>Experience (Years)</Label><Input type="number" min="0" {...staffForm.register('experienceYears')} /></div>
            <div><Label>Biometric Code (optional)</Label><Input {...staffForm.register('biometricCode')} placeholder="101" /></div>
            {editingEmployee && (
              <div>
                <Label>Status</Label>
                <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...staffForm.register('employmentStatus')}>
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="resigned">Resigned</option>
                  <option value="terminated">Terminated</option>
                </select>
              </div>
            )}
            <div><Label>Basic Salary</Label><Input type="number" min="0" {...staffForm.register('basic')} /></div>
            <div><Label>Allowances</Label><Input type="number" min="0" {...staffForm.register('allowances')} /></div>
            <div><Label>Deductions</Label><Input type="number" min="0" {...staffForm.register('deductions')} /></div>
            <div><Label>Bank Account (optional)</Label><Input {...staffForm.register('bankAccount')} placeholder="HDFC-XXXX1234" /></div>
            <div className="sm:col-span-2"><Label>Address</Label><Input {...staffForm.register('address')} placeholder="Residential address" /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setStaffModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={staffForm.formState.isSubmitting}>
              {editingEmployee ? 'Save Changes' : 'Save Employee'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={bulkCardOpen} onClose={() => setBulkCardOpen(false)} title="Bulk Generate Staff ID Cards">
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Generate printable PDF identity cards (with photo, employee code, department, and QR code) for all active{' '}
            {staffTypeFilter ? staffTypeFilter.replace('_', ' ') : 'teaching & non-teaching'} employees.
          </p>
          <div>
            <Label>Card Template</Label>
            <select
              className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={bulkTemplate}
              onChange={(e) => setBulkTemplate(e.target.value)}
            >
              <option value="classic">Classic (School Primary Branding)</option>
              <option value="modern">Modern (Accent Branding)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBulkCardOpen(false)}>Cancel</Button>
            <Button onClick={generateBulkIdCards} loading={generatingBulkCards}>
              <CreditCard className="h-4 w-4" />Generate PDF
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={assignModalOpen} onClose={() => setAssignModalOpen(false)} title="Assign Teacher to Class">
        <form onSubmit={assignForm.handleSubmit(onCreateAssignment)} className="space-y-3">
          <div>
            <Label>Academic Session</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('academicSessionId', { required: true })}>
              <option value="">Select session</option>
              {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Teacher</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('teacherId', { required: true })}>
              <option value="">Select teacher</option>
              {teachers.map((t) => <option key={t._id} value={t._id}>{t.firstName} {t.lastName} ({t.employeeCode})</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Class</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('classId', { required: true })}>
                <option value="">Select class</option>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Section</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('sectionId', { required: true })}>
                <option value="">Select section</option>
                {(sections || []).filter((s) => !selectedClassId || s.classId?._id === selectedClassId).map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <Label>Subject (optional)</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('subjectId')}>
              <option value="">Class Teacher Only</option>
              {(subjects || []).map((sub) => <option key={sub._id} value={sub._id}>{sub.name}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" {...assignForm.register('isClassTeacher')} /> Assign as Class Teacher
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAssignModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={assignForm.formState.isSubmitting}>Assign</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
