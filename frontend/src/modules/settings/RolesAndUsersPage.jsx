import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Shield, Sparkles, UserPlus } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Modal, Skeleton } from '../../components/common/ui.jsx';

export function RolesAndUsersPage() {
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [selectedPermissions, setSelectedPermissions] = useState(['dashboard:view']);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: roles, isLoading: rolesLoading } = useQuery({
    queryKey: ['school-roles'],
    queryFn: async () => (await apiClient.get('/roles')).data.data
  });

  const { data: permissionsCatalog } = useQuery({
    queryKey: ['school-permissions-catalog'],
    queryFn: async () => (await apiClient.get('/permissions')).data.data
  });

  const { data: users, isLoading: usersLoading } = useQuery({
    queryKey: ['school-users'],
    queryFn: async () => (await apiClient.get('/users')).data.data
  });

  const roleForm = useForm();
  const userForm = useForm();

  const statusMutation = useMutation({
    mutationFn: async ({ userId, status }) => apiClient.patch(`/users/${userId}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-users'] });
      toast.success('User status updated');
    },
    onError: (err) => toast.error('Update failed', getErrorMessage(err))
  });

  const seedRolesMutation = useMutation({
    mutationFn: async () => apiClient.post('/roles/seed-defaults'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['school-roles'] });
      toast.success('Default roles restored', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  async function onCreateRole(values) {
    try {
      await apiClient.post('/roles', {
        name: values.name,
        description: values.description,
        permissions: selectedPermissions
      });
      queryClient.invalidateQueries({ queryKey: ['school-roles'] });
      toast.success('Custom role created');
      roleForm.reset();
      setSelectedPermissions(['dashboard:view']);
      setRoleModalOpen(false);
    } catch (err) {
      toast.error('Failed to create role', getErrorMessage(err));
    }
  }

  async function onCreateUser(values) {
    try {
      await apiClient.post('/users', {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        roleIds: [values.roleId]
      });
      queryClient.invalidateQueries({ queryKey: ['school-users'] });
      toast.success('School user added');
      userForm.reset();
      setUserModalOpen(false);
    } catch (err) {
      toast.error('Failed to add user', getErrorMessage(err));
    }
  }

  function togglePerm(code) {
    setSelectedPermissions((prev) =>
      prev.includes(code) ? prev.filter((p) => p !== code) : [...prev, code]
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Roles & School Users</h1>
          <p className="text-xs text-muted-foreground">Manage granular RBAC roles and school memberships.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => seedRolesMutation.mutate()} loading={seedRolesMutation.isPending}>
            <Sparkles className="h-4 w-4" />
            Restore Default Roles
          </Button>
          <Button variant="outline" onClick={() => setRoleModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Role
          </Button>
          <Button onClick={() => setUserModalOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Add User
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              Roles ({roles?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {rolesLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              (roles || []).map((role) => (
                <div key={role._id} className="rounded-md border p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{role.name}</span>
                    <Badge variant={role.isSystem ? 'secondary' : 'default'}>
                      {role.isSystem ? 'System' : 'Custom'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{role.description || role.slug}</p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {role.permissions?.length || 0} permissions assigned
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>School Users ({users?.length || 0})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {usersLoading ? (
              <div className="p-5">
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">User</th>
                      <th className="px-4 py-3 font-medium">Roles</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(users || []).map((entry) => (
                      <tr key={entry.membershipId}>
                        <td className="px-4 py-3">
                          <p className="font-medium">
                            {entry.user?.firstName} {entry.user?.lastName}
                          </p>
                          <p className="text-xs text-muted-foreground">{entry.user?.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {entry.roles.map((r) => (
                              <Badge key={r.id} variant="secondary">
                                {r.name}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={entry.status === 'active' ? 'success' : 'destructive'}>
                            {entry.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              statusMutation.mutate({
                                userId: entry.user?._id,
                                status: entry.status === 'active' ? 'suspended' : 'active'
                              })
                            }
                          >
                            {entry.status === 'active' ? 'Suspend' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={roleModalOpen} onClose={() => setRoleModalOpen(false)} title="Create Custom Role" maxWidth="max-w-2xl">
        <form onSubmit={roleForm.handleSubmit(onCreateRole)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Role Name</Label>
              <Input {...roleForm.register('name', { required: true })} placeholder="Exam Coordinator" />
            </div>
            <div>
              <Label>Description</Label>
              <Input {...roleForm.register('description')} />
            </div>
          </div>
          <div>
            <Label>Permissions</Label>
            <div className="mt-2 grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto rounded-md border p-3 sm:grid-cols-3">
              {(permissionsCatalog || []).map((perm) => (
                <label key={perm.code} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedPermissions.includes(perm.code)}
                    onChange={() => togglePerm(perm.code)}
                  />
                  <span className="truncate font-mono text-[11px]">{perm.code}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRoleModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={roleForm.formState.isSubmitting}>Create Role</Button>
          </div>
        </form>
      </Modal>

      <Modal open={userModalOpen} onClose={() => setUserModalOpen(false)} title="Add School User">
        <form onSubmit={userForm.handleSubmit(onCreateUser)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>First Name</Label>
              <Input {...userForm.register('firstName', { required: true })} />
            </div>
            <div>
              <Label>Last Name</Label>
              <Input {...userForm.register('lastName')} />
            </div>
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" {...userForm.register('email', { required: true })} />
          </div>
          <div>
            <Label>Temporary Password</Label>
            <Input type="password" {...userForm.register('password', { required: true, minLength: 8 })} />
          </div>
          <div>
            <Label>Assign Role</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              {...userForm.register('roleId', { required: true })}
            >
              {(roles || []).map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setUserModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={userForm.formState.isSubmitting}>Add User</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
