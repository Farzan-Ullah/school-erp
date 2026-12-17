import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Modal, Skeleton } from '../../components/common/ui.jsx';

export function PlatformPlansPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: plans, isLoading } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => (await apiClient.get('/platform/plans')).data.data
  });

  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm({
    defaultValues: {
      currency: 'INR',
      trialDays: 14,
      maxStudents: 500,
      maxStaff: 50,
      storageGb: 10
    }
  });

  async function onCreatePlan(values) {
    try {
      await apiClient.post('/platform/plans', {
        code: values.code,
        name: values.name,
        description: values.description,
        monthlyPrice: Number(values.monthlyPrice),
        annualPrice: Number(values.annualPrice),
        currency: values.currency,
        maxStudents: Number(values.maxStudents),
        maxStaff: Number(values.maxStaff),
        storageAllowanceBytes: Number(values.storageGb) * 1024 * 1024 * 1024,
        trialDays: Number(values.trialDays),
        enabledModules: [
          'students',
          'academics',
          'attendance',
          'biometrics',
          'fees',
          'accounts',
          'inventory',
          'transport',
          'admissions',
          'examinations',
          'homework',
          'reports',
          'parent_portal'
        ]
      });
      queryClient.invalidateQueries({ queryKey: ['platform-plans'] });
      toast.success('Subscription plan created');
      reset();
      setModalOpen(false);
    } catch (err) {
      toast.error('Failed to create plan', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Subscription Plans</h1>
          <p className="text-xs text-muted-foreground">Manage the Standard plan (INR 2,999/month) with all ERP features unlocked.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Plan
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-56 w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(plans || []).map((plan) => (
            <Card key={plan._id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  <Badge variant={plan.isActive ? 'success' : 'secondary'}>
                    {plan.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div>
                  <span className="text-xl font-bold">
                    {plan.currency} {plan.monthlyPrice}
                  </span>
                  <span className="text-muted-foreground"> / month</span>
                  <p className="text-muted-foreground">Annual: {plan.currency} {plan.annualPrice}/yr</p>
                </div>
                <div className="space-y-1 border-t pt-2 text-muted-foreground">
                  <p>Max Students: <strong className="text-foreground">{plan.maxStudents}</strong></p>
                  <p>Max Staff: <strong className="text-foreground">{plan.maxStaff}</strong></p>
                  <p>
                    Storage: <strong className="text-foreground">{Math.round(plan.storageAllowanceBytes / (1024 * 1024 * 1024))} GB</strong>
                  </p>
                  <p>Trial: <strong className="text-foreground">{plan.trialDays} days</strong></p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Subscription Plan">
        <form onSubmit={handleSubmit(onCreatePlan)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Code</Label>
              <Input {...register('code', { required: true })} placeholder="custom_pro" />
            </div>
            <div>
              <Label>Name</Label>
              <Input {...register('name', { required: true })} placeholder="Custom Pro" />
            </div>
          </div>
          <div>
            <Label>Description</Label>
            <Input {...register('description')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Monthly Price</Label>
              <Input type="number" {...register('monthlyPrice', { required: true })} />
            </div>
            <div>
              <Label>Annual Price</Label>
              <Input type="number" {...register('annualPrice', { required: true })} />
            </div>
            <div>
              <Label>Max Students</Label>
              <Input type="number" {...register('maxStudents', { required: true })} />
            </div>
            <div>
              <Label>Max Staff</Label>
              <Input type="number" {...register('maxStaff', { required: true })} />
            </div>
            <div>
              <Label>Storage (GB)</Label>
              <Input type="number" {...register('storageGb', { required: true })} />
            </div>
            <div>
              <Label>Trial Days</Label>
              <Input type="number" {...register('trialDays')} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>Save Plan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
