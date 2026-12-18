import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Download } from 'lucide-react';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '../../components/common/ui.jsx';

export function IdCardsPage() {
  const [classId, setClassId] = useState('');
  const [template, setTemplate] = useState('classic');
  const [generating, setGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState(null);
  const toast = useToast();

  const { data: classes } = useQuery({
    queryKey: ['school-classes'],
    queryFn: async () => (await apiClient.get('/classes')).data.data
  });

  async function onGenerateBulk() {
    setGenerating(true);
    try {
      const res = await apiClient.post('/students/id-cards/bulk-generate', {
        classId: classId || undefined,
        template
      });
      setGeneratedResult(res.data.data);
      toast.success('ID cards generated', `Generated PDF for ${res.data.data.count} students.`);
    } catch (err) {
      toast.error('Generation failed', getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  }

  async function onDownloadPdf() {
    if (!generatedResult?.downloadUrl) return;
    try {
      const cleanPath = generatedResult.downloadUrl.replace('/api/v1', '');
      const fileResp = await apiClient.get(cleanPath, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(fileResp.data);
      window.open(blobUrl, '_blank');
    } catch (err) {
      toast.error('Download failed', getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Student ID Card Generator</h1>
        <p className="text-xs text-muted-foreground">Generate printable bulk PDF ID cards with QR codes and school branding.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            Bulk ID Card Configuration
          </CardTitle>
          <CardDescription>Select an optional class filter and template layout.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Class Filter</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">All Active Students</option>
                {(classes || []).map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>Card Template</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
              >
                <option value="classic">Classic Navy Header</option>
                <option value="modern">Modern Accent Header</option>
              </select>
            </div>
          </div>

          <Button onClick={onGenerateBulk} loading={generating}>
            Generate Bulk ID Cards PDF
          </Button>

          {generatedResult && (
            <div className="flex items-center justify-between rounded-md border bg-muted/40 p-4 text-xs">
              <span>
                Ready: <strong>{generatedResult.count}</strong> ID cards generated.
              </span>
              <Button size="sm" variant="outline" onClick={onDownloadPdf}>
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
