import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  buildBookSummaryKnowledgeText,
  deleteBookManuscript,
  getAllBookManuscripts,
  isManuscriptReadable,
  parseAndStoreBookFile,
  rechunkStoredManuscript,
  saveBookManuscript,
  searchBookPassages,
  subscribeBookVaultUpdates,
  type StoredBookManuscript,
} from '../packages/database/bookVault.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Textarea,
} from '../packages/ui/components.tsx';
import {
  AI_TWIN_STUDIO_KNOWLEDGE_PRESET,
  AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET,
  KNOWLEDGE_FOUNDATION_SLOTS,
  PIPELINE_STUDIO_OVERVIEW_PRESET,
  PROCESS_PROOF_KNOWLEDGE_PRESET,
  UBUNTU_PRELAUNCH_CHECKLIST_PRESET,
  UBUNTU_RECOVERY_KNOWLEDGE_PRESET,
} from '../packages/domains/index.ts';
import {
  createAuthorBookSchema,
  importKnowledgeDocSchema,
  type CreateAuthorBookInput,
  type ImportKnowledgeDocInput,
} from '../packages/shared/schemas.ts';
import type {
  BookLinkedProject,
  KnowledgeCategory,
  KnowledgeDocStatus,
} from '../packages/shared/types.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { useRouter } from '../packages/shared/router.tsx';
import { formatShortDate } from '../packages/ui/utils.ts';
import { SavedPromptsSection } from '../components/knowledge/SavedPromptsSection.tsx';

const CATEGORIES: Array<'All' | KnowledgeCategory> = [
  'All',
  'Brand Identity',
  'Product & Curriculum',
  'Architecture & Ops',
  'Governance & SOP',
];

const BOOK_PROJECT_FILTERS: Array<'All' | BookLinkedProject> = [
  'All',
  'Author-Level',
  'Ubuntu Addiction Recovery',
  'ProcessProof',
  'Pipeline Studio Assistant',
];

export function KnowledgePage() {
  const {
    settings,
    knowledgeDocs,
    authorBooks,
    savedPrompts,
    loading,
    addKnowledgeDoc,
    setKnowledgeDocStatus,
    removeKnowledgeDoc,
    addAuthorBook,
    importAuthorCatalog,
    removeAuthorBook,
    importUbuntuPrelaunch,
    importMasterPrompts,
    importPromptsFromCsv,
    addSavedPrompt,
    updateSavedPrompt,
    removeSavedPrompt,
    setPendingMissionPrompt,
    issueMission,
  } = useWorkspace();
  const { navigate } = useRouter();

  const [showImport, setShowImport] = React.useState(false);
  const [showAddBook, setShowAddBook] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submittingBook, setSubmittingBook] = React.useState(false);
  const [importingPreset, setImportingPreset] = React.useState(false);
  const [importingCatalog, setImportingCatalog] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = React.useState<'All' | KnowledgeCategory>('All');
  const [bookProjectFilter, setBookProjectFilter] = React.useState<'All' | BookLinkedProject>('All');
  const [search, setSearch] = React.useState('');
  const [expandedDocId, setExpandedDocId] = React.useState<string | null>(null);
  const [busyDocId, setBusyDocId] = React.useState<string | null>(null);
  const [busyBookId, setBusyBookId] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const standaloneBookInputRef = React.useRef<HTMLInputElement | null>(null);

  const [manuscripts, setManuscripts] = React.useState<StoredBookManuscript[]>([]);
  const [uploadingBookKey, setUploadingBookKey] = React.useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = React.useState<{ pct: number; label: string } | null>(null);
  const [expandedManuscriptKey, setExpandedManuscriptKey] = React.useState<string | null>(null);
  const [bookSearchQuery, setBookSearchQuery] = React.useState<Record<string, string>>({});
  const [bookChapterFilter, setBookChapterFilter] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    let cancelled = false;
    const upgradedOnce = new Set<string>();
    const load = async () => {
      const rows = await getAllBookManuscripts();
      if (cancelled) return;
      // Automatically upgrade legacy single-chapter ("Opening") readable books with smarter chapter detection
      const updatedRows = [...rows];
      let changed = false;
      for (let i = 0; i < updatedRows.length; i++) {
        const ms = updatedRows[i];
        if (
          !upgradedOnce.has(ms.key) &&
          ms.chapters.length <= 1 &&
          ms.chunks.length >= 2 &&
          isManuscriptReadable(ms)
        ) {
          upgradedOnce.add(ms.key);
          const rechunked = rechunkStoredManuscript(ms);
          if (rechunked.chapters.length > ms.chapters.length) {
            updatedRows[i] = rechunked;
            changed = true;
            void saveBookManuscript(rechunked);
          }
        }
      }
      if (!cancelled) {
        setManuscripts(changed ? updatedRows : rows);
      }
    };
    void load();
    const unsub = subscribeBookVaultUpdates(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const manuscriptByKey = React.useMemo(() => {
    const map: Record<string, StoredBookManuscript> = {};
    for (const m of manuscripts) map[m.key] = m;
    return map;
  }, [manuscripts]);

  const handleUploadManuscript = async (params: {
    key: string;
    bookTitle: string;
    authorName: string;
    file: File;
    createCatalogIfMissing?: boolean;
  }) => {
    setUploadingBookKey(params.key);
    setUploadProgress({ pct: 5, label: `Preparing ${params.file.name}...` });
    setFeedback(null);
    setErrorMsg(null);
    try {
      let targetKey = params.key;
      let targetTitle = params.bookTitle;
      if (params.createCatalogIfMissing) {
        const cleanTitle = params.file.name
          .replace(/\.(pdf|docx|epub|txt|md|markdown)$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .slice(0, 200);
        targetTitle = cleanTitle || 'Uploaded Book';
        await addAuthorBook({
          authorName: params.authorName || 'Melanie Koen',
          title: targetTitle,
          seriesName: '',
          scopeLabel: 'Full Manuscript Uploaded',
          linkedProject: 'Author-Level',
          roleInEcosystem: 'Full written manuscript uploaded directly to Book Vault for content grounding.',
          status: 'Published',
        });
        targetKey = `standalone-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${Date.now()}`;
      }
      const saved = await parseAndStoreBookFile({
        key: targetKey,
        bookTitle: targetTitle,
        authorName: params.authorName || 'Melanie Koen',
        file: params.file,
        onProgress: (pct, label) => setUploadProgress({ pct, label }),
      });
      setExpandedManuscriptKey(saved.key);
      const methodNote =
        saved.extractionMethod === 'ocr'
          ? ` using visual OCR on ${saved.ocrPagesProcessed ?? 0} page${saved.ocrPagesProcessed === 1 ? '' : 's'}`
          : saved.extractionMethod === 'mixed'
            ? ` (visual OCR recovered ${saved.ocrPagesProcessed ?? 0} custom-font page${saved.ocrPagesProcessed === 1 ? '' : 's'})`
            : '';
      setFeedback(
        `Indexed "${saved.bookTitle}"${methodNote} (${saved.totalWords.toLocaleString()} words across ${saved.chapters.length} chapters / ${saved.chunks.length} searchable passages).${saved.readabilityNote ? ` Note: ${saved.readabilityNote}` : ' Workers can now create content straight from inside this book!'}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to parse and store that book file.'
      );
    } finally {
      setUploadingBookKey(null);
      setUploadProgress(null);
    }
  };

  const handleSyncManuscriptOutline = async (ms: StoredBookManuscript) => {
    setBusyBookId(ms.key);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc({
        title: `Book Index: ${ms.bookTitle}`.slice(0, 200),
        category: 'Product & Curriculum',
        sourceType: 'Uploaded File',
        content: buildBookSummaryKnowledgeText(ms),
      });
      setFeedback(
        `Synced chapter outline & key excerpts for "${ms.bookTitle}" into cloud Knowledge.`
      );
    } catch {
      setErrorMsg('Unable to sync book outline to cloud Knowledge.');
    } finally {
      setBusyBookId(null);
    }
  };

  const handleSendPassageToMission = (ms: StoredBookManuscript, chapterTitle: string, excerpt: string) => {
    const now = new Date();
    setPendingMissionPrompt({
      id: `book-excerpt-${ms.key}-${now.getTime()}`,
      ownerId: '',
      name: `${ms.bookTitle} — ${chapterTitle}`,
      prompt: `Create original content grounded faithfully in this passage from my book "${ms.bookTitle}" (${chapterTitle}):\n\n"${excerpt.slice(0, 2500)}"\n\nTurn this into a practical post and short faceless video script in my brand voice. Keep the core message accurate to the book.`,
      category: 'Book Content',
      tags: 'book-excerpt,manuscript',
      aiTool: 'Command AI',
      projectScope: ms.bookTitle,
      status: 'Active',
      effectiveness: '5 Stars',
      createdAt: now,
      updatedAt: now,
    });
    navigate('/mission-control');
  };

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ImportKnowledgeDocInput>({
    resolver: zodResolver(importKnowledgeDocSchema),
    defaultValues: {
      title: '',
      category: 'Governance & SOP',
      sourceType: 'Pasted Markdown',
      content: '',
    },
  });

  const {
    register: registerBook,
    handleSubmit: handleSubmitBook,
    reset: resetBook,
    formState: { errors: bookErrors },
  } = useForm<CreateAuthorBookInput>({
    resolver: zodResolver(createAuthorBookSchema),
    defaultValues: {
      authorName: 'Melanie Koen',
      title: '',
      seriesName: '',
      scopeLabel: '',
      linkedProject: 'Author-Level',
      roleInEcosystem: '',
      status: 'Published',
    },
  });

  const hasBusinessProfile = Boolean(
    settings.businessName || settings.industry || settings.brandVoice
  );

  const hasPipelinePreset = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('pipeline studio')
  );
  const hasProcessProofPreset = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('processproof')
  );
  const hasUbuntuPreset = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('ubuntu addiction recovery')
  );
  const hasUbuntuPrelaunchPreset = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('pre-launch checklist')
  );
  const hasVideoStudioPreset = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('ai video asset studio')
  );
  const hasTwinStudioPreset = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('ai twin studio')
  );
  const hasMelanieCatalog = authorBooks.some((book) =>
    book.title.toLowerCase().includes('hurts, habits')
  );

  const filteredBooks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return authorBooks.filter((book) => {
      const matchesProject =
        bookProjectFilter === 'All' || book.linkedProject === bookProjectFilter;
      const matchesSearch =
        q === '' ||
        book.title.toLowerCase().includes(q) ||
        book.seriesName.toLowerCase().includes(q) ||
        book.scopeLabel.toLowerCase().includes(q) ||
        book.linkedProject.toLowerCase().includes(q) ||
        book.roleInEcosystem.toLowerCase().includes(q);
      return matchesProject && matchesSearch;
    });
  }, [authorBooks, bookProjectFilter, search]);

  const filteredDocs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return knowledgeDocs.filter((doc) => {
      const matchesCat = categoryFilter === 'All' || doc.category === categoryFilter;
      const matchesSearch =
        q === '' ||
        doc.title.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q) ||
        doc.usefulHighlights.toLowerCase().includes(q) ||
        doc.improvementNotes.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [knowledgeDocs, categoryFilter, search]);

  const onSubmit = async (data: ImportKnowledgeDocInput) => {
    setSubmitting(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc(data);
      reset({
        title: '',
        category: 'Governance & SOP',
        sourceType: 'Pasted Markdown',
        content: '',
      });
      setShowImport(false);
      setFeedback('Document imported, audited, and indexed for Executive Director context.');
    } catch {
      setErrorMsg('Failed to import knowledge document. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportPipelinePreset = async () => {
    setImportingPreset(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc(PIPELINE_STUDIO_OVERVIEW_PRESET);
      setFeedback(
        'Imported "Pipeline Studio — Project Overview & Brand Governance" with usefulness and improvement audit.'
      );
    } catch {
      setErrorMsg('Unable to import Pipeline Studio overview. Please try again.');
    } finally {
      setImportingPreset(false);
    }
  };

  const handleImportProcessProofPreset = async () => {
    setImportingPreset(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc(PROCESS_PROOF_KNOWLEDGE_PRESET);
      setFeedback(
        'Imported "ProcessProof — Project Context & Brand Governance" with usefulness and improvement audit.'
      );
    } catch {
      setErrorMsg('Unable to import ProcessProof context. Please try again.');
    } finally {
      setImportingPreset(false);
    }
  };

  const handleImportUbuntuPreset = async () => {
    setImportingPreset(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc(UBUNTU_RECOVERY_KNOWLEDGE_PRESET);
      setFeedback(
        'Imported "Ubuntu Addiction Recovery — Ecosystem, App, Website & Books" with usefulness and improvement audit.'
      );
    } catch {
      setErrorMsg('Unable to import Ubuntu Addiction Recovery context. Please try again.');
    } finally {
      setImportingPreset(false);
    }
  };

  const handleImportUbuntuPrelaunch = async () => {
    setImportingPreset(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const { taskCount } = await importUbuntuPrelaunch();
      setFeedback(
        `Imported "Ubuntu Recovery — Pre-Launch Checklist & Audit (Dec 2026)" and added ${taskCount} prioritized launch tasks to Workflow.`
      );
    } catch {
      setErrorMsg('Unable to import Ubuntu Pre-Launch Checklist. Please try again.');
    } finally {
      setImportingPreset(false);
    }
  };

  const handleImportVideoStudioPreset = async () => {
    setImportingPreset(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc(AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET);
      setFeedback(
        'Imported "AI Video Asset Studio — Architecture & Feature Audit" with usefulness and integration audit.'
      );
    } catch {
      setErrorMsg('Unable to import AI Video Asset Studio breakdown. Please try again.');
    } finally {
      setImportingPreset(false);
    }
  };

  const handleImportTwinStudioPreset = async () => {
    setImportingPreset(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addKnowledgeDoc(AI_TWIN_STUDIO_KNOWLEDGE_PRESET);
      setFeedback(
        'Imported "AI Twin Studio — Architecture, Audit & Integration Plan" with usefulness and technical debt audit.'
      );
    } catch {
      setErrorMsg('Unable to import AI Twin Studio documentation. Please try again.');
    } finally {
      setImportingPreset(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const cleanTitle = file.name.replace(/\.(md|txt|markdown)$/i, '').replace(/[-_]+/g, ' ');
      setValue('title', cleanTitle.slice(0, 200), { shouldValidate: true });
      setValue('sourceType', 'Uploaded File', { shouldValidate: true });
      setValue('content', text.slice(0, 25000), { shouldValidate: true });
      setShowImport(true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleStatusChange = async (docId: string, status: KnowledgeDocStatus) => {
    setBusyDocId(docId);
    try {
      await setKnowledgeDocStatus(docId, status);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDelete = async (docId: string) => {
    setBusyDocId(docId);
    try {
      await removeKnowledgeDoc(docId);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleCreateMissionFromAudit = async (title: string, improvementNotes: string) => {
    setBusyDocId(title);
    try {
      const goalText = `Resolve open improvements from ${title}: ${improvementNotes.replace(/\n/g, ' ')}`;
      const created = await issueMission(goalText, {
        assignedAgent: 'QA Director',
        stage: 'QA',
      });
      const params = new URLSearchParams({
        goal: goalText,
        worker: created.assignedAgent,
        category: 'Code & Trading',
      });
      navigate(`/mission-control?${params.toString()}`);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleImportMelanieCatalog = async () => {
    setImportingCatalog(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const { count } = await importAuthorCatalog();
      setFeedback(
        `Imported Melanie Koen author profile and ${count} books into your Author Catalog and Knowledge Base.`
      );
    } catch {
      setErrorMsg('Unable to import the Melanie Koen book catalog. Please try again.');
    } finally {
      setImportingCatalog(false);
    }
  };

  const onSubmitBook = async (data: CreateAuthorBookInput) => {
    setSubmittingBook(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addAuthorBook(data);
      resetBook({
        authorName: 'Melanie Koen',
        title: '',
        seriesName: '',
        scopeLabel: '',
        linkedProject: 'Author-Level',
        roleInEcosystem: '',
        status: 'Published',
      });
      setShowAddBook(false);
      setFeedback(`Added "${data.title}" to ${data.authorName}'s author catalog.`);
    } catch {
      setErrorMsg('Failed to save book. Please try again.');
    } finally {
      setSubmittingBook(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    setBusyBookId(bookId);
    try {
      await removeAuthorBook(bookId);
    } finally {
      setBusyBookId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Knowledge
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Import brand guides, project briefs, and operational specs so the Knowledge Manager and Executive Director stay aligned.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!hasPipelinePreset ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportPipelinePreset()}
              disabled={importingPreset}
            >
              <FileText className="h-4 w-4" />
              <span>
                {importingPreset ? 'Importing...' : 'Import Pipeline Studio'}
              </span>
            </Button>
          ) : null}
          {!hasProcessProofPreset ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportProcessProofPreset()}
              disabled={importingPreset}
            >
              <FileText className="h-4 w-4" />
              <span>
                {importingPreset ? 'Importing...' : 'Import ProcessProof'}
              </span>
            </Button>
          ) : null}
          {!hasUbuntuPreset ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportUbuntuPreset()}
              disabled={importingPreset}
            >
              <FileText className="h-4 w-4" />
              <span>
                {importingPreset ? 'Importing...' : 'Import Ubuntu Recovery'}
              </span>
            </Button>
          ) : null}
          {!hasUbuntuPrelaunchPreset ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportUbuntuPrelaunch()}
              disabled={importingPreset}
            >
              <FileText className="h-4 w-4" />
              <span>
                {importingPreset ? 'Importing...' : 'Import Ubuntu Pre-Launch'}
              </span>
            </Button>
          ) : null}
          {!hasVideoStudioPreset ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportVideoStudioPreset()}
              disabled={importingPreset}
            >
              <FileText className="h-4 w-4" />
              <span>
                {importingPreset ? 'Importing...' : 'Import AI Video Studio'}
              </span>
            </Button>
          ) : null}
          {!hasTwinStudioPreset ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportTwinStudioPreset()}
              disabled={importingPreset}
            >
              <FileText className="h-4 w-4" />
              <span>
                {importingPreset ? 'Importing...' : 'Import AI Twin Studio'}
              </span>
            </Button>
          ) : null}
          <a
            href="/COMMANDAI_GUIDE.md"
            download="COMMANDAI_GUIDE.md"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <Download className="h-4 w-4" />
            <span>Download Guide (.md)</span>
          </a>
          <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            <span>Upload .md / .txt</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            onChange={handleFileUpload}
            className="hidden"
          />
          <Button onClick={() => setShowImport((v) => !v)}>
            <Plus className="h-4 w-4" />
            <span>{showImport ? 'Close Importer' : 'Import Knowledge'}</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-blue-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
          {feedback.includes('Workflow') ? (
            <button
              type="button"
              onClick={() => navigate('/workflow')}
              className="font-medium text-[#2563EB] hover:text-blue-400 whitespace-nowrap cursor-pointer"
            >
              Open Workflow
            </button>
          ) : null}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {/* Knowledge Importer */}
      {showImport ? (
        <Card>
          <CardHeader>
            <CardTitle>Import Knowledge Document</CardTitle>
            <CardDescription>
              Paste Markdown, brand guides, or architecture notes. CommandAI automatically audits usefulness and improvement gaps on import.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="kb-title">Document Title</Label>
                  <Input
                    id="kb-title"
                    placeholder="Ubuntu Addiction Recovery — Authoritative Brand Guide"
                    {...register('title')}
                  />
                  {errors.title ? (
                    <p className="text-xs text-red-400">{errors.title.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="kb-category">Category</Label>
                  <select
                    id="kb-category"
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                    {...register('category')}
                  >
                    <option value="Brand Identity">Brand Identity</option>
                    <option value="Product & Curriculum">Product & Curriculum</option>
                    <option value="Architecture & Ops">Architecture & Ops</option>
                    <option value="Governance & SOP">Governance & SOP</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="kb-content">Markdown or Reference Content</Label>
                <Textarea
                  id="kb-content"
                  rows={8}
                  placeholder="Paste your brand guide, product rules, or system overview..."
                  className="min-h-[180px] font-mono text-xs leading-relaxed"
                  {...register('content')}
                />
                {errors.content ? (
                  <p className="text-xs text-red-400">{errors.content.message}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setValue('title', PIPELINE_STUDIO_OVERVIEW_PRESET.title, {
                        shouldValidate: true,
                      });
                      setValue('category', PIPELINE_STUDIO_OVERVIEW_PRESET.category, {
                        shouldValidate: true,
                      });
                      setValue('sourceType', PIPELINE_STUDIO_OVERVIEW_PRESET.sourceType, {
                        shouldValidate: true,
                      });
                      setValue('content', PIPELINE_STUDIO_OVERVIEW_PRESET.content, {
                        shouldValidate: true,
                      });
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    Prefill Pipeline Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('title', PROCESS_PROOF_KNOWLEDGE_PRESET.title, {
                        shouldValidate: true,
                      });
                      setValue('category', PROCESS_PROOF_KNOWLEDGE_PRESET.category, {
                        shouldValidate: true,
                      });
                      setValue('sourceType', PROCESS_PROOF_KNOWLEDGE_PRESET.sourceType, {
                        shouldValidate: true,
                      });
                      setValue('content', PROCESS_PROOF_KNOWLEDGE_PRESET.content, {
                        shouldValidate: true,
                      });
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    Prefill ProcessProof
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('title', UBUNTU_RECOVERY_KNOWLEDGE_PRESET.title, {
                        shouldValidate: true,
                      });
                      setValue('category', UBUNTU_RECOVERY_KNOWLEDGE_PRESET.category, {
                        shouldValidate: true,
                      });
                      setValue('sourceType', UBUNTU_RECOVERY_KNOWLEDGE_PRESET.sourceType, {
                        shouldValidate: true,
                      });
                      setValue('content', UBUNTU_RECOVERY_KNOWLEDGE_PRESET.content, {
                        shouldValidate: true,
                      });
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    Prefill Ubuntu Recovery
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('title', UBUNTU_PRELAUNCH_CHECKLIST_PRESET.title, {
                        shouldValidate: true,
                      });
                      setValue('category', UBUNTU_PRELAUNCH_CHECKLIST_PRESET.category, {
                        shouldValidate: true,
                      });
                      setValue('sourceType', UBUNTU_PRELAUNCH_CHECKLIST_PRESET.sourceType, {
                        shouldValidate: true,
                      });
                      setValue('content', UBUNTU_PRELAUNCH_CHECKLIST_PRESET.content, {
                        shouldValidate: true,
                      });
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    Prefill Ubuntu Pre-Launch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('title', AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET.title, {
                        shouldValidate: true,
                      });
                      setValue('category', AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET.category, {
                        shouldValidate: true,
                      });
                      setValue('sourceType', AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET.sourceType, {
                        shouldValidate: true,
                      });
                      setValue('content', AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET.content, {
                        shouldValidate: true,
                      });
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    Prefill AI Video Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('title', AI_TWIN_STUDIO_KNOWLEDGE_PRESET.title, {
                        shouldValidate: true,
                      });
                      setValue('category', AI_TWIN_STUDIO_KNOWLEDGE_PRESET.category, {
                        shouldValidate: true,
                      });
                      setValue('sourceType', AI_TWIN_STUDIO_KNOWLEDGE_PRESET.sourceType, {
                        shouldValidate: true,
                      });
                      setValue('content', AI_TWIN_STUDIO_KNOWLEDGE_PRESET.content, {
                        shouldValidate: true,
                      });
                      setValue('usefulHighlights', AI_TWIN_STUDIO_KNOWLEDGE_PRESET.usefulHighlights, {
                        shouldValidate: true,
                      });
                      setValue('improvementNotes', AI_TWIN_STUDIO_KNOWLEDGE_PRESET.improvementNotes, {
                        shouldValidate: true,
                      });
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    Prefill AI Twin Studio
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <Button type="button" variant="ghost" onClick={() => setShowImport(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Importing & Auditing...' : 'Import & Audit Document'}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Active Business Context */}
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Active Company Context</CardTitle>
            <CardDescription className="mt-1">
              {hasBusinessProfile
                ? 'Synchronized from your Business Profile settings.'
                : 'Configure your Business Profile in Settings to populate shared company context.'}
            </CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/settings')}>
            Edit Profile
          </Button>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-6 md:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Business Name</p>
            <p className="mt-1 text-sm font-medium text-white">
              {settings.businessName || 'Not configured'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Industry</p>
            <p className="mt-1 text-sm font-medium text-white">
              {settings.industry || 'Not configured'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Brand Voice</p>
            <p className="mt-1 text-sm text-slate-300">
              {settings.brandVoice || 'Not configured'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Author Profile & Book Catalog */}
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="font-display text-lg font-semibold text-white">
                Author Profile: Melanie Koen
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                {authorBooks.length} {authorBooks.length === 1 ? 'book' : 'books'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Shared author-level catalog mapping published books, curricula, and operational blueprints to their brand or project.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={standaloneBookInputRef}
              type="file"
              accept=".pdf,.docx,.epub,.txt,.md,.markdown"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleUploadManuscript({
                    key: `standalone-${Date.now()}`,
                    bookTitle: file.name.replace(/\.[^/.]+$/, ''),
                    authorName: 'Melanie Koen',
                    file,
                    createCatalogIfMissing: true,
                  });
                }
                e.target.value = '';
              }}
            />
            <Button
              size="sm"
              disabled={Boolean(uploadingBookKey)}
              onClick={() => standaloneBookInputRef.current?.click()}
            >
              {uploadingBookKey ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{uploadingBookKey ? 'Indexing Book...' : 'Upload Book File'}</span>
            </Button>
            {!hasMelanieCatalog ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleImportMelanieCatalog()}
                disabled={importingCatalog}
              >
                <BookOpen className="h-4 w-4" />
                <span>
                  {importingCatalog ? 'Importing Books...' : 'Import Melanie Koen Books (9)'}
                </span>
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={showAddBook ? 'ghost' : 'outline'}
              onClick={() => setShowAddBook((v) => !v)}
            >
              <Plus className="h-4 w-4" />
              <span>{showAddBook ? 'Close Book Form' : 'Add Book'}</span>
            </Button>
          </div>
        </div>

        {showAddBook ? (
          <Card>
            <CardHeader>
              <CardTitle>Add Book to Author Profile</CardTitle>
              <CardDescription>
                Register a book or curriculum title and link it to the author profile or a specific venture.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitBook(onSubmitBook)} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="book-author">Author Name</Label>
                    <Input id="book-author" {...registerBook('authorName')} />
                    {bookErrors.authorName ? (
                      <p className="text-xs text-red-400">{bookErrors.authorName.message}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="book-title">Book Title</Label>
                    <Input
                      id="book-title"
                      placeholder="Hurts, Habits & Hang-ups — Phase 1: Awareness & Foundations"
                      {...registerBook('title')}
                    />
                    {bookErrors.title ? (
                      <p className="text-xs text-red-400">{bookErrors.title.message}</p>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="book-series">Series / Collection</Label>
                    <Input
                      id="book-series"
                      placeholder="Hurts, Habits & Hang-ups"
                      {...registerBook('seriesName')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="book-scope">Scope / Days</Label>
                    <Input
                      id="book-scope"
                      placeholder="Days 1–30"
                      {...registerBook('scopeLabel')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="book-project">Linked Project</Label>
                    <select
                      id="book-project"
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                      {...registerBook('linkedProject')}
                    >
                      <option value="Author-Level">Author-Level</option>
                      <option value="Ubuntu Addiction Recovery">Ubuntu Addiction Recovery</option>
                      <option value="ProcessProof">ProcessProof</option>
                      <option value="Pipeline Studio Assistant">Pipeline Studio Assistant</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="book-status">Status</Label>
                    <select
                      id="book-status"
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                      {...registerBook('status')}
                    >
                      <option value="Published">Published</option>
                      <option value="In Production">In Production</option>
                      <option value="Blueprint">Blueprint</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="book-role">Role in Ecosystem</Label>
                  <Textarea
                    id="book-role"
                    rows={2}
                    placeholder="Explain how this title fits the author catalog or feeds a project knowledge base..."
                    {...registerBook('roleInEcosystem')}
                  />
                  {bookErrors.roleInEcosystem ? (
                    <p className="text-xs text-red-400">{bookErrors.roleInEcosystem.message}</p>
                  ) : null}
                </div>

                <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                  <Button type="button" variant="ghost" onClick={() => setShowAddBook(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submittingBook}>
                    {submittingBook ? 'Saving...' : 'Save Book'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {uploadProgress ? (
          <div className="space-y-1.5 rounded-xl border border-blue-500/35 bg-blue-950/20 px-4 py-3">
            <div className="flex items-center justify-between gap-2 text-xs text-blue-200">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {uploadProgress.label}
              </span>
              <span className="font-mono tabular-nums">{uploadProgress.pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-blue-500 transition-all"
                style={{ width: `${Math.max(5, uploadProgress.pct)}%` }}
              />
            </div>
          </div>
        ) : null}

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-300">
          <strong className="text-white">How to add full written books:</strong> Click{' '}
          <span className="text-blue-300 font-medium">Upload Book File</span> (or{' '}
          <span className="text-blue-300 font-medium">Upload Manuscript</span> on any book card below) with a{' '}
          <span className="font-mono text-slate-200">.pdf, .docx, .epub, .txt, or .md</span> file.
          Full manuscripts are indexed locally in your browser Book Vault — no chat window limits and no 25,000-character cap — and Mission Control automatically pulls matching passages from inside your books when generating content.
        </div>

        {/* Standalone uploaded manuscripts that don't match an existing Author Book card ID */}
        {manuscripts.filter((m) => !authorBooks.some((b) => b.id === m.key)).length > 0 ? (
          <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Indexed Manuscripts in Book Vault
            </p>
            <div className="divide-y divide-slate-800/80">
              {manuscripts
                .filter((m) => !authorBooks.some((b) => b.id === m.key))
                .map((ms) => {
                  const isOpen = expandedManuscriptKey === ms.key;
                  const readable = isManuscriptReadable(ms);
                  const isUploadingThis = uploadingBookKey === ms.key;
                  const q = bookSearchQuery[ms.key] ?? '';
                  const activeCh = bookChapterFilter[ms.key] ?? 'ALL';
                  const matches =
                    isOpen && readable
                      ? activeCh !== 'ALL'
                        ? ms.chunks
                            .filter((ch) => ch.chapterTitle === activeCh)
                            .filter((ch) => !q.trim() || ch.text.toLowerCase().includes(q.trim().toLowerCase()))
                            .slice(0, 12)
                            .map((ch) => ({
                              bookKey: ms.key,
                              bookTitle: ms.bookTitle,
                              chapterTitle: ch.chapterTitle,
                              text: ch.text,
                              score: 1,
                            }))
                        : searchBookPassages([ms], q, { bookKey: ms.key, limit: 8 })
                      : [];
                  const pageBadge =
                    ms.totalPdfPages && ms.totalPdfPages > 0
                      ? ms.extractionMethod === 'ocr' || ms.extractionMethod === 'mixed'
                        ? ` · ${ms.ocrPagesProcessed ?? 0}/${ms.totalPdfPages} PDF pages`
                        : ` · ${ms.totalPdfPages} PDF pages`
                      : '';
                  return (
                    <div key={ms.key} className="py-3 first:pt-1 last:pb-0 space-y-2.5">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{ms.bookTitle}</p>
                          {readable ? (
                            <p className="text-xs text-emerald-300/90 font-mono tabular-nums">
                              {ms.fileName} · {ms.totalWords.toLocaleString()} words · {ms.chapters.length} chapter{ms.chapters.length === 1 ? '' : 's'} · {ms.chunks.length} passages{pageBadge}
                              {ms.extractionMethod === 'ocr' || ms.extractionMethod === 'mixed'
                                ? ' · Visual OCR'
                                : ''}
                            </p>
                          ) : (
                            <p className="flex items-start gap-1.5 text-xs text-amber-300">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>
                                Unreadable PDF text layer ({ms.fileName}) — symbols/spaces extracted instead of words. Click Replace File to re-read automatically with OCR, or upload a .docx/.epub/.txt copy.
                              </span>
                            </p>
                          )}
                          {ms.readabilityNote ? (
                            <p className="text-[11px] text-amber-200/80">{ms.readabilityNote}</p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            id={`standalone-replace-${ms.key}`}
                            type="file"
                            accept=".pdf,.docx,.epub,.txt,.md,.markdown"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleUploadManuscript({
                                  key: ms.key,
                                  bookTitle: ms.bookTitle,
                                  authorName: ms.authorName,
                                  file,
                                });
                              }
                              e.target.value = '';
                            }}
                          />
                          <Button
                            size="sm"
                            variant={readable ? 'outline' : 'secondary'}
                            disabled={Boolean(uploadingBookKey)}
                            onClick={() =>
                              document.getElementById(`standalone-replace-${ms.key}`)?.click()
                            }
                          >
                            {isUploadingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            <span>{isUploadingThis ? 'Reading...' : 'Replace File'}</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setExpandedManuscriptKey(isOpen ? null : ms.key)}
                          >
                            {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
                            <span>{isOpen ? 'Close' : 'Search Inside'}</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyBookId === ms.key || !readable}
                            onClick={() => void handleSyncManuscriptOutline(ms)}
                          >
                            <span>Sync Outline</span>
                          </Button>
                          <button
                            type="button"
                            aria-label={`Remove manuscript ${ms.bookTitle}`}
                            onClick={() => void deleteBookManuscript(ms.key)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      {isOpen ? (
                        <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                          {!readable ? (
                            <p className="rounded-lg border border-amber-500/35 bg-amber-950/30 p-3 text-xs leading-relaxed text-amber-200">
                              This file&apos;s stored text is garbled (missing PDF font-encoding table). Click <strong>Replace File</strong> above to re-upload the PDF so automatic visual OCR reads the real pages, or upload the original <strong>.docx / .epub / .txt</strong> manuscript.
                            </p>
                          ) : (
                            <>
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-[11px] font-medium text-slate-400">
                                    Detected sections ({ms.chapters.length}):
                                  </p>
                                  {ms.chapters.length <= 1 ? (
                                    <span className="text-[11px] text-amber-300">
                                      No explicit &ldquo;Chapter&rdquo; headings found yet — click passages below to verify the text is accurate.
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBookChapterFilter((prev) => ({ ...prev, [ms.key]: 'ALL' }))
                                    }
                                    className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer ${
                                      activeCh === 'ALL'
                                        ? 'border-blue-500 bg-blue-950/60 text-blue-200'
                                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    All ({ms.chunks.length})
                                  </button>
                                  {ms.chapters.map((ch) => (
                                    <button
                                      key={`${ms.key}-ch-${ch}`}
                                      type="button"
                                      onClick={() =>
                                        setBookChapterFilter((prev) => ({ ...prev, [ms.key]: ch }))
                                      }
                                      className={`rounded-md border px-2 py-1 text-[11px] max-w-[260px] truncate cursor-pointer ${
                                        activeCh === ch
                                          ? 'border-blue-500 bg-blue-950/60 text-blue-200'
                                          : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                                      }`}
                                      title={ch}
                                    >
                                      {ch}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <Input
                                placeholder="Search keywords, quotes, or chapters inside this book..."
                                value={q}
                                onChange={(e) =>
                                  setBookSearchQuery((prev) => ({ ...prev, [ms.key]: e.target.value }))
                                }
                              />
                              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                {matches.map((match, idx) => (
                                  <div
                                    key={`${ms.key}-m-${idx}`}
                                    className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-semibold text-blue-300">
                                        {match.chapterTitle}
                                      </span>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                          handleSendPassageToMission(ms, match.chapterTitle, match.text)
                                        }
                                      >
                                        <Send className="h-3 w-3" />
                                        <span>Create Content</span>
                                      </Button>
                                    </div>
                                    <p className="text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
                                      {match.text.slice(0, 700)}
                                      {match.text.length > 700 ? '…' : ''}
                                    </p>
                                  </div>
                                ))}
                                {matches.length === 0 ? (
                                  <p className="text-xs text-slate-500">No matching passages found.</p>
                                ) : null}
                              </div>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
            </div>
          </div>
        ) : null}

        {authorBooks.length === 0 ? (
          <EmptyState
            title="No books added under Melanie Koen yet"
            description="Import your 9-book catalog across Hurts, Habits & Hang-ups, I Relapsed, Now What?, Kindness Corner, Fighting Over Wi-Fi, The SME Owner's Guide to CCMA-Proof Discipline, and AI-Powered 30-Day Content System."
            action={
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => void handleImportMelanieCatalog()}
                  disabled={importingCatalog}
                >
                  {importingCatalog ? 'Importing Books...' : 'Import Melanie Koen Books (9)'}
                </Button>
                <Button variant="secondary" onClick={() => setShowAddBook(true)}>
                  Add Book Manually
                </Button>
              </div>
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1 w-fit">
              {BOOK_PROJECT_FILTERS.map((proj) => (
                <button
                  key={proj}
                  type="button"
                  onClick={() => setBookProjectFilter(proj)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    bookProjectFilter === proj
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {proj}
                </button>
              ))}
            </div>

            {filteredBooks.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900 px-6 py-8 text-center text-sm text-slate-400">
                No books match this project filter or search query.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900">
                {filteredBooks.map((book) => {
                  const isBusy = busyBookId === book.id;
                  const ms =
                    manuscriptByKey[book.id] ||
                    manuscripts.find(
                      (m) => m.bookTitle.toLowerCase() === book.title.toLowerCase()
                    );
                  const isExpanded = Boolean(ms && expandedManuscriptKey === ms.key);
                  const isUploadingThis = uploadingBookKey === book.id;
                  const q = ms ? (bookSearchQuery[ms.key] ?? '') : '';
                  const searchMatches =
                    ms && isExpanded
                      ? searchBookPassages([ms], q, { bookKey: ms.key, limit: 5 })
                      : [];
                  const metaParts = [
                    book.seriesName,
                    book.scopeLabel,
                    book.linkedProject,
                    book.authorName,
                  ].filter(Boolean);

                  return (
                    <div key={book.id} className="px-6 py-4 space-y-3">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            {metaParts.map((part, idx) => (
                              <React.Fragment key={`${book.id}-m-${idx}`}>
                                {idx > 0 ? <span aria-hidden="true">·</span> : null}
                                <span
                                  className={
                                    part === book.linkedProject ? 'text-slate-200 font-medium' : undefined
                                  }
                                >
                                  {part}
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                          <h4 className="text-sm font-semibold text-white">{book.title}</h4>
                          <p className="text-xs leading-relaxed text-slate-400">
                            {book.roleInEcosystem}
                          </p>
                          {ms ? (
                            isManuscriptReadable(ms) ? (
                              <div className="space-y-0.5 pt-0.5">
                                <p className="text-xs font-medium text-emerald-400 font-mono tabular-nums">
                                  Full manuscript indexed: {ms.fileName} · {ms.totalWords.toLocaleString()} words · {ms.chapters.length} chapter{ms.chapters.length === 1 ? '' : 's'}
                                  {ms.totalPdfPages && ms.totalPdfPages > 0
                                    ? ms.extractionMethod === 'ocr' || ms.extractionMethod === 'mixed'
                                      ? ` · ${ms.ocrPagesProcessed ?? 0}/${ms.totalPdfPages} PDF pages`
                                      : ` · ${ms.totalPdfPages} PDF pages`
                                    : ''}
                                  {ms.extractionMethod === 'ocr' || ms.extractionMethod === 'mixed'
                                    ? ' · Visual OCR'
                                    : ''}
                                </p>
                                {ms.readabilityNote ? (
                                  <p className="text-[11px] text-amber-300/90">{ms.readabilityNote}</p>
                                ) : null}
                              </div>
                            ) : (
                              <p className="flex items-start gap-1.5 pt-0.5 text-xs font-medium text-amber-300">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>
                                  Unreadable PDF text layer ({ms.fileName}) — click Replace File to re-read with visual OCR, or upload .docx / .epub / .txt.
                                </span>
                              </p>
                            )
                          ) : (
                            <p className="pt-0.5 text-xs text-slate-500">
                              Metadata only — upload the manuscript (.pdf, .docx, .epub, .txt, .md) so workers quote the real book.
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            id={`book-file-${book.id}`}
                            type="file"
                            accept=".pdf,.docx,.epub,.txt,.md,.markdown"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleUploadManuscript({
                                  key: book.id,
                                  bookTitle: book.title,
                                  authorName: book.authorName,
                                  file,
                                });
                              }
                              e.target.value = '';
                            }}
                          />
                          <Button
                            size="sm"
                            variant={ms ? 'outline' : 'secondary'}
                            disabled={Boolean(uploadingBookKey)}
                            onClick={() =>
                              document.getElementById(`book-file-${book.id}`)?.click()
                            }
                          >
                            {isUploadingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {isUploadingThis
                                ? 'Indexing...'
                                : ms
                                  ? 'Replace File'
                                  : 'Upload Manuscript'}
                            </span>
                          </Button>
                          {ms ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setExpandedManuscriptKey(isExpanded ? null : ms.key)
                              }
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <Search className="h-3.5 w-3.5" />
                              )}
                              <span>{isExpanded ? 'Hide' : 'Search'}</span>
                            </Button>
                          ) : null}
                          <span
                            className={
                              book.status === 'Published'
                                ? 'text-xs font-medium text-emerald-400'
                                : book.status === 'Blueprint'
                                  ? 'text-xs font-medium text-[#2563EB]'
                                  : 'text-xs font-medium text-amber-400'
                            }
                          >
                            {book.status}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${book.title}`}
                            disabled={isBusy}
                            onClick={() => void handleDeleteBook(book.id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {ms && isExpanded ? (
                        <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/75 p-3.5">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-slate-300">
                              <strong className="text-white">{ms.chapters.length} chapters</strong> ·{' '}
                              {ms.chunks.length} searchable passages
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyBookId === ms.key || !isManuscriptReadable(ms)}
                                onClick={() => void handleSyncManuscriptOutline(ms)}
                              >
                                <span>Sync Outline to Knowledge</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void deleteBookManuscript(ms.key)}
                              >
                                <span className="text-red-300">Remove File</span>
                              </Button>
                            </div>
                          </div>
                          <Input
                            placeholder="Search keywords, themes, or quotes inside this book..."
                            value={q}
                            onChange={(e) =>
                              setBookSearchQuery((prev) => ({
                                ...prev,
                                [ms.key]: e.target.value,
                              }))
                            }
                          />
                          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                            {searchMatches.map((match, idx) => (
                              <div
                                key={`${ms.key}-res-${idx}`}
                                className="rounded-lg border border-slate-800 bg-slate-900 p-2.5 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-blue-300">
                                    {match.chapterTitle}
                                  </span>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      handleSendPassageToMission(
                                        ms,
                                        match.chapterTitle,
                                        match.text
                                      )
                                    }
                                  >
                                    <Send className="h-3 w-3" />
                                    <span>Create Content</span>
                                  </Button>
                                </div>
                                <p className="text-xs leading-relaxed text-slate-300 line-clamp-4">
                                  {match.text}
                                </p>
                              </div>
                            ))}
                            {searchMatches.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                No matching passages found for “{q}”.
                              </p>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Master Prompt Library */}
      <SavedPromptsSection
        prompts={savedPrompts}
        search={search}
        onImportMasterPrompts={importMasterPrompts}
        onImportCsvPrompts={importPromptsFromCsv}
        onAddPrompt={addSavedPrompt}
        onUpdatePrompt={updateSavedPrompt}
        onRemovePrompt={removeSavedPrompt}
        onUseInMission={(prompt) => {
          setPendingMissionPrompt(prompt);
          navigate('/mission-control');
        }}
      />

      {/* Imported Documents & Audit Findings */}
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search knowledge..."
              aria-label="Search knowledge"
              className="pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="h-32 rounded-xl border border-slate-800 bg-slate-900" />
            <div className="h-32 rounded-xl border border-slate-800 bg-slate-900" />
          </div>
        ) : filteredDocs.length === 0 ? (
          <EmptyState
            title={
              knowledgeDocs.length === 0
                ? 'No knowledge documents imported yet'
                : 'No matching knowledge documents'
            }
            description={
              knowledgeDocs.length === 0
                ? 'Import your Pipeline Studio overview or paste a Markdown brand guide to audit reusable rules and open improvements.'
                : 'Try clearing your search filter or selecting a different category.'
            }
            action={
              knowledgeDocs.length === 0 ? (
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => void handleImportPipelinePreset()} disabled={importingPreset}>
                    {importingPreset ? 'Importing...' : 'Import Pipeline Studio Overview'}
                  </Button>
                  <Button variant="secondary" onClick={() => setShowImport(true)}>
                    Paste Custom Document
                  </Button>
                </div>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            {filteredDocs.map((doc) => {
              const isExpanded = expandedDocId === doc.id;
              const isBusy = busyDocId === doc.id || busyDocId === doc.title;

              return (
                <Card key={doc.id}>
                  <CardContent className="p-6 space-y-5">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span>{doc.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{doc.sourceType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatShortDate(doc.createdAt)}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-white">{doc.title}</h3>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-xs">
                        <span
                          className={
                            doc.status === 'Indexed'
                              ? 'font-medium text-emerald-400'
                              : doc.status === 'Needs Review'
                                ? 'font-medium text-amber-400'
                                : 'font-medium text-slate-500'
                          }
                        >
                          {doc.status}
                        </span>
                      </div>
                    </div>

                    {/* Audit Findings: Useful vs Improvements */}
                    <div className="grid grid-cols-1 gap-6 border-t border-slate-800 pt-5 lg:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-200">
                          What Is Useful for CommandAI
                        </p>
                        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-400">
                          {doc.usefulHighlights || 'No highlights extracted.'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-200">
                          What Can Be Improved
                        </p>
                        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-400">
                          {doc.improvementNotes || 'No gaps flagged.'}
                        </p>
                      </div>
                    </div>

                    {isExpanded ? (
                      <div className="border-t border-slate-800 pt-4">
                        <p className="mb-2 text-xs font-medium text-slate-300">
                          Source Document Content
                        </p>
                        <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-300">
                          {doc.content}
                        </pre>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span>Hide source</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span>View source</span>
                            </>
                          )}
                        </button>

                        {doc.status !== 'Indexed' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(doc.id, 'Indexed')}
                            className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Mark Indexed
                          </button>
                        ) : null}

                        {doc.status !== 'Superseded' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(doc.id, 'Superseded')}
                            className="text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Mark Superseded
                          </button>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-3">
                        {doc.improvementNotes ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              void handleCreateMissionFromAudit(doc.title, doc.improvementNotes)
                            }
                          >
                            Convert Improvements to Mission
                          </Button>
                        ) : null}
                        <button
                          type="button"
                          aria-label={`Delete ${doc.title}`}
                          disabled={isBusy}
                          onClick={() => void handleDelete(doc.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Baseline Knowledge Foundation Slots */}
      <div className="space-y-3 pt-2">
        <h3 className="font-display text-base font-semibold text-white">
          Core Operating System Slots
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {KNOWLEDGE_FOUNDATION_SLOTS.map((slot) => (
            <Card key={slot.id}>
              <CardContent className="p-6 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">{slot.category}</span>
                  <span
                    className={
                      slot.status === 'Indexed'
                        ? 'font-medium text-[#2563EB]'
                        : 'text-slate-500'
                    }
                  >
                    {slot.status}
                  </span>
                </div>
                <h4 className="text-base font-semibold text-white">{slot.title}</h4>
                <p className="text-sm leading-relaxed text-slate-400">{slot.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
