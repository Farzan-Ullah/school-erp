import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, Shield } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { setSession } from '../../app/authSlice.js';
import { isSingleOriginHost, resolveFrontendContext } from '../../utils/tenantContext.js';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from '../../components/common/ui.jsx';
import { useToast } from '../../hooks/useAppHooks.js';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required')
});

export function LoginPage() {
  const { realm, subdomain } = resolveFrontendContext();
  const isPlatform = realm === 'platform';
  const needsWorkspacePick = realm === 'public' && !subdomain;
  const [workspaceInput, setWorkspaceInput] = useState('');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();

  const { data: branding } = useQuery({
    queryKey: ['school-branding', subdomain],
    queryFn: async () => (await apiClient.get('/school/branding')).data.data,
    enabled: !isPlatform && Boolean(subdomain),
    retry: false
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values) {
    try {
      let effectiveIsPlatform = isPlatform;

      if (needsWorkspacePick) {
        const cleanSub = workspaceInput.trim().toLowerCase();
        if (!cleanSub) {
          toast.error('Workspace required', 'Enter your school subdomain (or "admin" for Super Admin).');
          return;
        }
        window.sessionStorage.setItem('dev_subdomain_override', cleanSub);
        effectiveIsPlatform = cleanSub === 'admin';
      }

      if (effectiveIsPlatform) {
        const res = await apiClient.post('/platform/auth/login', values);
        const { accessToken, refreshToken, user } = res.data.data;
        dispatch(setSession({ realm: 'platform', accessToken, refreshToken, user }));
        toast.success('Welcome back', 'Signed in to Super Admin Console.');
        navigate('/platform/dashboard');
      } else {
        const res = await apiClient.post('/auth/login', values);
        const { accessToken, refreshToken, user, tenant, roles, permissions } = res.data.data;
        dispatch(setSession({ realm: 'tenant', accessToken, refreshToken, user, tenant, roles, permissions }));
        toast.success('Signed in', `Welcome to ${tenant.name}`);
        const isParentOnly =
          permissions.includes('parent_portal:view') && !permissions.includes('dashboard:view');
        navigate(isParentOnly ? '/parent/dashboard' : '/dashboard');
      }
    } catch (err) {
      toast.error('Sign in failed', getErrorMessage(err));
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            {isPlatform ? (
              <Shield className="h-5 w-5" />
            ) : branding?.logoUrl ? (
              <img src={branding.logoUrl} alt={branding.name} className="h-11 w-11 rounded-lg object-cover" />
            ) : (
              <GraduationCap className="h-5 w-5" />
            )}
          </div>
          <CardTitle>
            {isPlatform ? 'Platform Super Admin' : branding?.name || `${subdomain || 'School'} ERP`}
          </CardTitle>
          <CardDescription>
            {isPlatform
              ? 'Sign in to manage schools, subscriptions, and platform settings'
              : needsWorkspacePick
              ? 'Enter your school subdomain and credentials to sign in'
              : `Sign in to ${subdomain || 'your school'} portal`}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {needsWorkspacePick && (
              <div className="space-y-1">
                <Label htmlFor="workspaceCode">School Subdomain (or &quot;admin&quot;)</Label>
                <Input
                  id="workspaceCode"
                  placeholder="e.g. sunrise or greenfield"
                  value={workspaceInput}
                  onChange={(e) => setWorkspaceInput(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" placeholder="you@school.edu" {...register('email')} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {!isPlatform && (
                  <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                    Forgot password?
                  </Link>
                )}
              </div>
              <Input id="password" type="password" placeholder="••••••••" {...register('password')} />
              {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
            </div>

            <Button type="submit" className="w-full" loading={isSubmitting}>
              Sign In
            </Button>

            {isSingleOriginHost() && (
              <div className="border-t pt-3 text-center">
                <button
                  type="button"
                  onClick={() => {
                    window.sessionStorage.removeItem('dev_subdomain_override');
                    window.location.href = '/';
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                >
                  Switch workspace / Register a new school
                </button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
