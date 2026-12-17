import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, CheckCircle2, ArrowRight, ShieldCheck, Building2 } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { buildSubdomainUrl, isSingleOriginHost } from '../../utils/tenantContext.js';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Badge, Skeleton } from '../../components/common/ui.jsx';
import { useToast } from '../../hooks/useAppHooks.js';

const schema = z.object({
  schoolName: z.string().min(2, 'School name is required'),
  subdomain: z
    .string()
    .min(3, 'At least 3 characters')
    .max(32)
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/, 'Lowercase letters, numbers, and hyphens only'),
  schoolEmail: z.string().email('Valid school email required'),
  phone: z.string().optional().default(''),
  planCode: z.string().min(1),
  billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
  adminFirstName: z.string().min(1, 'Admin first name required'),
  adminLastName: z.string().optional().default(''),
  adminEmail: z.string().email('Valid admin email required'),
  adminPassword: z.string().min(8, 'Minimum 8 characters')
});

export function PublicRegisterPage() {
  const toast = useToast();
  const [createdResult, setCreatedResult] = useState(null);
  const [existingSubdomain, setExistingSubdomain] = useState('');

  const { data: plans, isLoading: plansLoading } = useQuery({
    queryKey: ['public-plans'],
    queryFn: async () => (await apiClient.get('/public/plans')).data.data
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      planCode: 'standard',
      billingCycle: 'monthly'
    }
  });

  const selectedPlan = watch('planCode');
  const subdomainPreview = watch('subdomain') || 'yourschool';

  async function onSubmit(values) {
    try {
      const res = await apiClient.post('/public/schools/register', values);
      setCreatedResult(res.data.data);
      toast.success('School workspace provisioned!', `Subdomain ${res.data.data.tenant.subdomain} is live.`);
    } catch (err) {
      toast.error('Registration failed', getErrorMessage(err));
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/60 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">YourSchoolERP</span>
            <Badge variant="secondary">Nursery – Class 8</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <form
              className="flex items-center gap-1.5"
              onSubmit={async (e) => {
                e.preventDefault();
                const raw = existingSubdomain.trim();
                if (!raw) {
                  toast.error('Enter your school code or name (e.g. greenfield)');
                  return;
                }
                let resolvedSub = raw.toLowerCase();
                try {
                  const res = await apiClient.get('/public/resolve-school', { params: { q: raw } });
                  resolvedSub = res.data.data.subdomain;
                } catch (err) {
                  toast.error('School not found', getErrorMessage(err));
                  return;
                }
                if (isSingleOriginHost()) {
                  window.sessionStorage.setItem('dev_subdomain_override', resolvedSub);
                  window.location.href = `/login?tenant=${encodeURIComponent(resolvedSub)}`;
                } else {
                  window.location.href = buildSubdomainUrl(resolvedSub, '/login');
                }
              }}
            >
              <Input
                value={existingSubdomain}
                onChange={(e) => setExistingSubdomain(e.target.value)}
                placeholder="School code (e.g. greenfield)"
                className="h-8 w-44 text-xs"
              />
              <Button type="submit" size="sm" variant="outline">
                School Login
              </Button>
            </form>
            <a
              href={buildSubdomainUrl('admin', '/login')}
              onClick={(e) => {
                if (isSingleOriginHost()) {
                  e.preventDefault();
                  window.sessionStorage.setItem('dev_subdomain_override', 'admin');
                  window.location.href = '/login?tenant=admin';
                }
              }}
              className="rounded-md border px-3 py-1.5 font-medium hover:bg-accent"
            >
              Super Admin Console
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div>
            <Badge>Multi-Tenant SaaS ERP</Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">
              Launch your school’s dedicated ERP in minutes.
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Built for Nursery, Primary, and Middle Schools. Isolated school subdomains, student &
              fee management, biometric attendance, and a responsive Parent Portal.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg border bg-card p-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" />
              <div className="text-xs">
                <p className="font-semibold">Strict Tenant Data Isolation</p>
                <p className="text-muted-foreground">
                  Every school gets an isolated subdomain, RBAC roles, and tenant-scoped records.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg border bg-card p-3.5">
              <Building2 className="mt-0.5 h-4 w-4 text-primary" />
              <div className="text-xs">
                <p className="font-semibold">Instant Subdomain Provisioning</p>
                <p className="text-muted-foreground">
                  Access your portal immediately at{' '}
                  <code className="rounded bg-muted px-1 py-0.5">{subdomainPreview}.yourschoolerp.com</code>
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Available Plans
            </p>
            {plansLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : (
              <div className="grid gap-2">
                {(plans || []).map((plan) => (
                  <button
                    key={plan._id}
                    type="button"
                    onClick={() => setValue('planCode', plan.code)}
                    className={`flex items-center justify-between rounded-lg border p-3 text-left transition ${
                      selectedPlan === plan.code
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'bg-card hover:bg-accent/50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{plan.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Up to {plan.maxStudents} students · {plan.maxStaff} staff · {plan.trialDays}d trial
                      </p>
                    </div>
                    <div className="text-right text-xs font-semibold">
                      {plan.currency} {plan.monthlyPrice}/mo
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          {createdResult ? (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                  <CardTitle>School Registered Successfully</CardTitle>
                </div>
                <CardDescription>
                  Your isolated school ERP workspace is ready for {createdResult.tenant.name}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md bg-muted p-4 text-xs space-y-1.5">
                  <p>
                    <span className="text-muted-foreground">Subdomain:</span>{' '}
                    <strong>{createdResult.tenant.subdomain}</strong>
                  </p>
                  <p>
                    <span className="text-muted-foreground">School Admin:</span>{' '}
                    <strong>{createdResult.adminUser.email}</strong>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Plan:</span>{' '}
                    <strong>{createdResult.plan.name}</strong> ({createdResult.subscription.status})
                  </p>
                </div>
                <Button
                  className="w-full"
                  onClick={() => {
                    if (isSingleOriginHost()) {
                      window.sessionStorage.setItem('dev_subdomain_override', createdResult.tenant.subdomain);
                      window.location.href = `/login?tenant=${encodeURIComponent(createdResult.tenant.subdomain)}`;
                    } else {
                      window.location.href = buildSubdomainUrl(createdResult.tenant.subdomain, '/login');
                    }
                  }}
                >
                  Open School Login Portal
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Register Your School</CardTitle>
                <CardDescription>Create an isolated school tenant and administrator account.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="schoolName">School Name</Label>
                      <Input id="schoolName" placeholder="Sunrise Public School" {...register('schoolName')} />
                      {errors.schoolName && <p className="text-xs text-destructive">{errors.schoolName.message}</p>}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="subdomain">School Subdomain</Label>
                      <Input id="subdomain" placeholder="sunrise" {...register('subdomain')} />
                      {errors.subdomain && <p className="text-xs text-destructive">{errors.subdomain.message}</p>}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="schoolEmail">Official School Email</Label>
                      <Input id="schoolEmail" type="email" placeholder="office@sunrise.edu" {...register('schoolEmail')} />
                      {errors.schoolEmail && <p className="text-xs text-destructive">{errors.schoolEmail.message}</p>}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="phone">Phone</Label>
                      <Input id="phone" placeholder="+91 9876543210" {...register('phone')} />
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <p className="mb-3 text-xs font-semibold text-muted-foreground">
                      Initial School Administrator Account
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="adminFirstName">First Name</Label>
                        <Input id="adminFirstName" placeholder="Priya" {...register('adminFirstName')} />
                        {errors.adminFirstName && (
                          <p className="text-xs text-destructive">{errors.adminFirstName.message}</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="adminLastName">Last Name</Label>
                        <Input id="adminLastName" placeholder="Sharma" {...register('adminLastName')} />
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="adminEmail">Admin Email</Label>
                        <Input id="adminEmail" type="email" placeholder="principal@sunrise.edu" {...register('adminEmail')} />
                        {errors.adminEmail && <p className="text-xs text-destructive">{errors.adminEmail.message}</p>}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="adminPassword">Password</Label>
                        <Input id="adminPassword" type="password" placeholder="Min. 8 characters" {...register('adminPassword')} />
                        {errors.adminPassword && (
                          <p className="text-xs text-destructive">{errors.adminPassword.message}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" loading={isSubmitting}>
                    Create School Workspace
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
