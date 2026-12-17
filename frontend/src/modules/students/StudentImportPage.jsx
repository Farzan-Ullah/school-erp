import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Upload, FileSpreadsheet, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '../../components/common/ui.jsx';

export function StudentImportPage() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [sessionId, setSessionId] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: sessions } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });

  const { data: jobs } = useQuery({
    queryKey: ['student-import-jobs'],
    queryFn: async () => (await apiClient.get('/students/import-jobs')).data.data
  });

  async function downloadTemplate() {
    try {
      const res = await apiClient.get('/students/import-template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'student-import-template.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Template download failed', getErrorMessage(err));
    }
  }

  async function runImport(mode) {
    if (!selectedFile || !sessionId) {
      toast.error('Select academic session and spreadsheet file');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('academicSessionId', sessionId);
      formData.append('mode', mode);

      const res = await apiClient.post('/students/bulk-import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (mode === 'preview') {
        setPreviewData(res.data.data);
        toast.success('Validation complete', `${res.data.data.validCount} valid, ${res.data.data.errorCount} errors.`);
      } else {
        setPreviewData(null);
        setSelectedFile(null);
        queryClient.invalidateQueries({ queryKey: ['student-import-jobs'] });
        queryClient.invalidateQueries({ queryKey: ['students'] });
        queryClient.invalidateQueries({ queryKey: ['school-dashboard-overview'] });
        toast.success('Import completed', `Imported ${res.data.data.successRows} students.`);
      }
    } catch (err) {
      toast.error('Import failed', getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function downloadErrorReport(jobId) {
    try {
      const res = await apiClient.get(`/students/import-jobs/${jobId}/error-report`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `import-errors-${jobId}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Error report download failed', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Bulk Student Excel Import</h1>
          <p className="text-xs text-muted-foreground">Upload XLSX or CSV files with row-wise validation and duplicate detection.</p>
        </div>
        <Button variant="outline" onClick={downloadTemplate}>
          <Download className="h-4 w-4" />
          Download Excel Template
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            Upload & Validate
          </CardTitle>
          <CardDescription>Invalid or duplicate rows are never silently imported.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Target Academic Session</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
              >
                <option value="">Select session</option>
                {(sessions || []).map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>Spreadsheet File (.xlsx or .csv)</Label>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] || null);
                  setPreviewData(null);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => runImport('preview')} loading={submitting}>
              Preview & Validate
            </Button>
            <Button onClick={() => runImport('commit')} loading={submitting}>
              <Upload className="h-4 w-4" />
              Import Valid Students
            </Button>
          </div>
        </CardContent>
      </Card>

      {previewData && (
        <Card>
          <CardHeader>
            <CardTitle>Validation Summary</CardTitle>
            <CardDescription>
              Total: {previewData.totalRows} · Valid: {previewData.validCount} · Errors: {previewData.errorCount}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-3 text-xs">
              <Badge variant="success">
                <CheckCircle2 className="mr-1 h-3 w-3" /> {previewData.validCount} Ready to Import
              </Badge>
              {previewData.errorCount > 0 && (
                <Badge variant="destructive">
                  <AlertTriangle className="mr-1 h-3 w-3" /> {previewData.errorCount} Row Errors
                </Badge>
              )}
            </div>
            {previewData.errors?.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-md border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/40">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Admission No</th>
                      <th className="px-3 py-2">Issues</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {previewData.errors.map((err, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2">{err.rowNumber}</td>
                        <td className="px-3 py-2 font-mono">{err.admissionNumber || '—'}</td>
                        <td className="px-3 py-2 text-destructive">{err.errors.join('; ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Import Job History</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Imported</th>
                  <th className="px-4 py-3">Failed</th>
                  <th className="px-4 py-3 text-right">Error Report</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(jobs || []).map((job) => (
                  <tr key={job._id}>
                    <td className="px-4 py-3 text-xs">{new Date(job.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs">{job.totalRows}</td>
                    <td className="px-4 py-3 text-xs text-emerald-600">{job.successRows}</td>
                    <td className="px-4 py-3 text-xs text-destructive">{job.failedRows}</td>
                    <td className="px-4 py-3 text-right">
                      {job.errorReportFileId ? (
                        <Button size="sm" variant="outline" onClick={() => downloadErrorReport(job._id)}>
                          <Download className="h-3.5 w-3.5" />
                          Download Errors
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
