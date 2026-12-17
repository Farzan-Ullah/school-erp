import { useDispatch, useSelector } from 'react-redux';
import { pushToast } from '../app/uiSlice.js';

export function useToast() {
  const dispatch = useDispatch();
  return {
    toast: ({ title, description = '', variant = 'default' }) =>
      dispatch(pushToast({ title, description, variant })),
    success: (title, description = '') =>
      dispatch(pushToast({ title, description, variant: 'success' })),
    error: (title, description = '') =>
      dispatch(pushToast({ title, description, variant: 'destructive' }))
  };
}

export function usePermission() {
  const permissions = useSelector((s) => s.auth.permissions || []);
  const set = new Set(permissions);
  return {
    permissions,
    can: (perm) => set.has(perm),
    canAny: (...perms) => perms.some((p) => set.has(p))
  };
}
