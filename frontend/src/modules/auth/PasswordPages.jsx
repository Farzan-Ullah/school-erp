import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from '../../components/common/ui.jsx';
import { useToast } from '../../hooks/useAppHooks.js';

const forgotSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8, 'Minimum 8 characters')
});

export function ForgotPasswordPage() {
  const toast = useToast();
  const [devToken, setDevToken] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(forgotSchema) });

  async function onSubmit(values) {
    try {
      const res = await apiClient.post('/auth/forgot-password', values);
      setDevToken(res.data.data?.resetToken || null);
      toast.success('Reset requested', res.data.message);
    } catch (err) {
      toast.error('Request failed', getErrorMessage(err));
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Forgot Password</CardTitle>
          <CardDescription>Enter your school email to receive a password reset token.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" {...register('email')} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
            <Button type="submit" className="w-full" loading={isSubmitting}>
              Send Reset Link
            </Button>
          </form>

          {devToken && (
            <div className="rounded-md bg-muted p-3 text-xs">
              <p className="font-semibold">Dev Reset Token:</p>
              <code className="break-all">{devToken}</code>
              <div className="mt-2">
                <Link to={`/reset-password?token=${devToken}`} className="text-primary underline">
                  Proceed to Reset Password
                </Link>
              </div>
            </div>
          )}

          <div className="text-center text-xs">
            <Link to="/login" className="text-muted-foreground hover:text-foreground">
              Back to sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function ResetPasswordPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const initialToken = new URLSearchParams(window.location.search).get('token') || '';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: initialToken }
  });

  async function onSubmit(values) {
    try {
      await apiClient.post('/auth/reset-password', values);
      toast.success('Password reset', 'You can now sign in with your new password.');
      navigate('/login');
    } catch (err) {
      toast.error('Reset failed', getErrorMessage(err));
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Reset Password</CardTitle>
          <CardDescription>Provide your reset token and choose a new password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="token">Reset Token</Label>
              <Input id="token" {...register('token')} />
              {errors.token && <p className="text-xs text-destructive">{errors.token.message}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="newPassword">New Password</Label>
              <Input id="newPassword" type="password" {...register('newPassword')} />
              {errors.newPassword && <p className="text-xs text-destructive">{errors.newPassword.message}</p>}
            </div>
            <Button type="submit" className="w-full" loading={isSubmitting}>
              Reset Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
