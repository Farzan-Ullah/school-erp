import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CreditCard, Sparkles } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Skeleton } from '../../components/common/ui.jsx';

export function SchoolSettingsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['school-profile'],
    queryFn: async () => (await apiClient.get('/school/profile')).data.data
  });

  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm();
  const brandForm = useForm();
  const notifForm = useForm();

  const seedAllMutation = useMutation({
    mutationFn: async () => apiClient.post('/school/seed-defaults'),
    onSuccess: (res) => {
      [
        'academic-sessions',
        'school-classes',
        'school-sections',
        'school-subjects',
        'school-periods',
        'school-holidays',
        'school-roles',
        'fee-categories',
        'school-accounts',
        'expense-categories',
        'inventory-categories',
        'grading-systems',
        'employees',
        'students',
        'school-dashboard-overview'
      ].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      toast.success('School defaults initialized', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  useEffect(() => {
    if (data?.settings) {
      reset({
        schoolName: data.settings.schoolName || '',
        affiliationNumber: data.settings.affiliationNumber || '',
        board: data.settings.board || '',
        phone: data.settings.phone || '',
        email: data.settings.email || '',
        address: data.settings.address || '',
        city: data.settings.city || '',
        state: data.settings.state || '',
        pinCode: data.settings.pinCode || ''
      });
      brandForm.reset({
        logoUrl: data.settings.logoUrl || '',
        primaryColor: data.settings.branding?.primaryColor || '#0f172a',
        accentColor: data.settings.branding?.accentColor || '#2563eb',
        tagline: data.settings.branding?.tagline || ''
      });
      notifForm.reset({
        inAppEnabled: data.settings.notificationPreferences?.inAppEnabled ?? true,
        emailEnabled: data.settings.notificationPreferences?.emailEnabled ?? false,
        smsEnabled: data.settings.notificationPreferences?.smsEnabled ?? false,
        whatsappEnabled: data.settings.notificationPreferences?.whatsappEnabled ?? false
      });
    }
  }, [data, reset, brandForm, notifForm]);

  async function saveProfile(values) {
    try {
      await apiClient.patch('/school/profile', values);
      queryClient.invalidateQueries({ queryKey: ['school-profile'] });
      toast.success('School profile updated');
    } catch (err) {
      toast.error('Failed to update profile', getErrorMessage(err));
    }
  }

  async function saveBranding(values) {
    try {
      await apiClient.patch('/school/branding', values);
      queryClient.invalidateQueries({ queryKey: ['school-profile'] });
      queryClient.invalidateQueries({ queryKey: ['school-branding'] });
      toast.success('Branding updated');
    } catch (err) {
      toast.error('Failed to update branding', getErrorMessage(err));
    }
  }

  async function saveNotificationPrefs(values) {
    try {
      await apiClient.patch('/school/settings', {
        notificationPreferences: {
          inAppEnabled: Boolean(values.inAppEnabled),
          emailEnabled: Boolean(values.emailEnabled),
          smsEnabled: Boolean(values.smsEnabled),
          whatsappEnabled: Boolean(values.whatsappEnabled)
        }
      });
      queryClient.invalidateQueries({ queryKey: ['school-profile'] });
      toast.success('Notification preferences updated');
    } catch (err) {
      toast.error('Failed to save preferences', getErrorMessage(err));
    }
  }

  if (isLoading) return <Skeleton className="h-72 w-full" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">School Settings &amp; Branding</h1>
          <p className="text-xs text-muted-foreground">Configure your school identity, contact info, and portal branding.</p>
        </div>
        <Link to="/settings/subscription">
          <Button variant="outline" size="sm">
            <CreditCard className="h-4 w-4" />
            View Subscription &amp; Usage
          </Button>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>School Profile</CardTitle>
            <CardDescription>Displayed on ID cards, receipts, and reports.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(saveProfile)} className="space-y-3">
              <div>
                <Label>School Name</Label>
                <Input {...register('schoolName', { required: true })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Board</Label>
                  <Input {...register('board')} placeholder="CBSE / ICSE / State" />
                </div>
                <div>
                  <Label>Affiliation Number</Label>
                  <Input {...register('affiliationNumber')} />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input type="email" {...register('email')} />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input {...register('phone')} />
                </div>
              </div>
              <div>
                <Label>Address</Label>
                <Input {...register('address')} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>City</Label>
                  <Input {...register('city')} />
                </div>
                <div>
                  <Label>State</Label>
                  <Input {...register('state')} />
                </div>
                <div>
                  <Label>PIN Code</Label>
                  <Input {...register('pinCode')} />
                </div>
              </div>
              <Button type="submit" loading={isSubmitting}>Save Profile</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Portal Branding</CardTitle>
            <CardDescription>Customize your subdomain login and header theme.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={brandForm.handleSubmit(saveBranding)} className="space-y-3">
              <div>
                <Label>Logo URL</Label>
                <Input {...brandForm.register('logoUrl')} placeholder="https://..." />
              </div>
              <div>
                <Label>School Tagline</Label>
                <Input {...brandForm.register('tagline')} placeholder="Excellence in Education" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Primary Color</Label>
                  <Input type="color" className="h-10 p-1" {...brandForm.register('primaryColor')} />
                </div>
                <div>
                  <Label>Accent Color</Label>
                  <Input type="color" className="h-10 p-1" {...brandForm.register('accentColor')} />
                </div>
              </div>
              <Button type="submit" loading={brandForm.formState.isSubmitting}>Save Branding</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Notification Channel Preferences</CardTitle>
          <CardDescription>Control which communication channels are enabled for your school.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={notifForm.handleSubmit(saveNotificationPrefs)} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="flex items-center gap-2 rounded-md border p-3">
                <input type="checkbox" {...notifForm.register('inAppEnabled')} />
                In-App Notifications
              </label>
              <label className="flex items-center gap-2 rounded-md border p-3">
                <input type="checkbox" {...notifForm.register('emailEnabled')} />
                Email Gateway
              </label>
              <label className="flex items-center gap-2 rounded-md border p-3">
                <input type="checkbox" {...notifForm.register('smsEnabled')} />
                SMS Gateway
              </label>
              <label className="flex items-center gap-2 rounded-md border p-3">
                <input type="checkbox" {...notifForm.register('whatsappEnabled')} />
                WhatsApp Business API
              </label>
            </div>
            <Button type="submit" loading={notifForm.formState.isSubmitting}>Save Notification Preferences</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Seed All School Defaults</CardTitle>
          <CardDescription>
            Idempotently initialize recommended master catalogs across Academics, Roles, Fees, Accounts, Inventory, and Examinations. Safe to run multiple times without creating duplicates.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="outline"
            onClick={() => seedAllMutation.mutate()}
            loading={seedAllMutation.isPending}
          >
            <Sparkles className="h-4 w-4" />
            Seed All School Defaults
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
