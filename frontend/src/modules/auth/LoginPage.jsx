import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, Shield } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { setSession, clearSession } from '../../app/authSlice.js';
import { isSingleOriginHost, resolveFrontendContext } from '../../utils/tenantContext.js';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from '../../components/common/ui.jsx';
import { useToast } from '../../hooks/useAppHooks.js';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required')
});

export function LoginPage() {
  const { realm, subdomain } = resolveFrontendContext();
  const singleOrigin = isSingleOriginHost();
  const isPlatform = realm === 'platform';
  const showWorkspaceField = singleOrigin && !isPlatform;

  const [workspaceInput, setWorkspaceInput] = useState(subdomain || '');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();

  const effectivePreviewSubdomain = (workspaceInput || subdomain || '').trim().toLowerCase();

  const { data: branding } = useQuery({
    queryKey: ['school-branding', effectivePreviewSubdomain],
    queryFn: async () =>
      (
        await apiClient.get('/school/branding', {
          headers: effectivePreviewSubdomain ? { 'X-Tenant-Subdomain': effectivePreviewSubdomain } : {}
        })
      ).data.data,
    enabled: !isPlatform && Boolean(effectivePreviewSubdomain) && /^[a-z0-9-]+$/.test(effectivePreviewSubdomain),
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
      let resolvedSub = subdomain;

      if (!isPlatform && singleOrigin) {
        const raw = workspaceInput.trim();
        if (!raw) {
          toast.error('School required', 'Enter your school subdomain or name (e.g. greenfield).');
          return;
        }
        if (raw.toLowerCase() === 'admin') {
          window.sessionStorage.setItem('dev_subdomain_override', 'admin');
          effectiveIsPlatform = true;
          resolvedSub = 'admin';
        } else {
          const lookupRes = await apiClient.get('/public/resolve-school', { params: { q: raw } });
          resolvedSub = lookupRes.data.data.subdomain;
          window.sessionStorage.setItem('dev_subdomain_override', resolvedSub);
        }
      }

      if (effectiveIsPlatform) {
        const res = await apiClient.post('/platform/auth/login', values, {
          headers: singleOrigin ? { 'X-Tenant-Subdomain': 'admin' } : {}
        });
        const { accessToken, refreshToken, user } = res.data.data;
        dispatch(setSession({ realm: 'platform', accessToken, refreshToken, user }));
        toast.success('Welcome back', 'Signed in to Super Admin Console.');
        navigate('/platform/dashboard');
      } else {
        const res = await apiClient.post('/auth/login', values, {
          headers: singleOrigin && resolvedSub ? { 'X-Tenant-Subdomain': resolvedSub } : {}
        });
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
              : `Sign in to ${branding?.name || subdomain || 'your school'} portal`}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {showWorkspaceField && (
              <div className="space-y-1">
                <Label htmlFor="workspaceCode">School Code / Name</Label>
                <Input
                  id="workspaceCode"
                  placeholder="e.g. greenfield or Green Field"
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
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>

            {isSubmitting && (
              <p className="text-center text-[11px] text-muted-foreground">
                Waking up free server if idle (may take 30–50 seconds on first request)...
              </p>
            )}

            {singleOrigin && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    dispatch(clearSession());
                    window.sessionStorage.removeItem('dev_subdomain_override');
                    window.location.href = '/?tenant=public';
                  }}
                  className="text-muted-foreground hover:text-foreground underline"
                >
                  Register / Home
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dispatch(clearSession());
                    if (isPlatform) {
                      window.sessionStorage.removeItem('dev_subdomain_override');
                      window.location.href = '/login?tenant=public';
                    } else {
                      window.sessionStorage.setItem('dev_subdomain_override', 'admin');
                      window.location.href = '/login?tenant=admin';
                    }
                  }}
                  className="text-primary hover:underline"
                >
                  {isPlatform ? 'Switch to School Login' : 'Super Admin Login'}
                </button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
