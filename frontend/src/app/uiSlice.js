import { createSlice } from '@reduxjs/toolkit';

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem('sms_theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const initialTheme = getInitialTheme();
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialTheme === 'dark');
}

let toastSeq = 1;

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    theme: initialTheme,
    sidebarCollapsed: false,
    toasts: []
  },
  reducers: {
    toggleTheme(state) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem('sms_theme', state.theme);
      document.documentElement.classList.toggle('dark', state.theme === 'dark');
    },
    toggleSidebar(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    pushToast(state, action) {
      state.toasts.push({
        id: toastSeq++,
        variant: action.payload.variant || 'default',
        title: action.payload.title,
        description: action.payload.description || ''
      });
    },
    dismissToast(state, action) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    }
  }
});

export const { toggleTheme, toggleSidebar, pushToast, dismissToast } = uiSlice.actions;
export default uiSlice.reducer;
