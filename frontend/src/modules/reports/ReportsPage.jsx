import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText, BarChart3 } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '../../components/common/ui.jsx';

const REPORT_TYPES = [
  { key: 'students', label: 'Students Directory' },
  { key: 'attendance', label: 'Attendance Summary' },
  { key: 'fees', label: 'Fee Collection' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'inventory', label: 'Inventory Stock' },
  { key: 'transport', label: 'Transport Roster' }
];

export function ReportsPage() {
  const [reportType, setReportType] = useState('students');
  const toast = useToast();

  const { data: report, isLoading } = useQuery({
    queryKey: ['school-report', reportType],
    queryFn: async () => (await apiClient.get(`/reports/${reportType}`, { params: { format: 'json' } })).data.data
  });

  async function exportFile(format) {
    try {
      const res = await apiClient.get(`/reports/${reportType}`, {
        params: { format },
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}-report.${format}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Export failed', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Reports & Exports</h1>
          <p className="text-xs text-muted-foreground">Generate tenant-branded PDF and Excel reports across school modules.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportFile('xlsx')}>
            <FileSpreadsheet className="h-4 w-4" /> Export Excel
          </Button>
          <Button onClick={() => exportFile('pdf')}>
            <FileText className="h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {REPORT_TYPES.map((rt) => (
          <Button
            key={rt.key}
            size="sm"
            variant={reportType === rt.key ? 'default' : 'ghost'}
            onClick={() => setReportType(rt.key)}
          >
            {rt.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              {report?.title} ({report?.rows?.length || 0} records)
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => exportFile('xlsx')}>
              <Download className="h-3.5 w-3.5" /> .xlsx
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-muted-foreground">
                  <tr>
                    {(report?.columns || []).map((col) => (
                      <th key={col.key} className="px-4 py-2.5 font-medium">{col.header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(report?.rows || []).length === 0 ? (
                    <tr>
                      <td colSpan={report?.columns?.length || 1} className="px-4 py-8 text-center text-muted-foreground">
                        No records available for this report.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row, idx) => (
                      <tr key={idx}>
                        {report.columns.map((col) => (
                          <td key={col.key} className="px-4 py-2.5">{row[col.key] ?? '—'}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
