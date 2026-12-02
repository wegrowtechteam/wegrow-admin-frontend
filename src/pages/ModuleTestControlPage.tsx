import React, { useState, useEffect, useMemo } from 'react';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import api from '../api/client';
import {
  ShieldCheck,
  CheckSquare,
  Square,
  BookOpen,
  Award,
  Layers,
  Clock,
  CheckCircle,
  AlertCircle,
  Lock,
  Unlock,
  ChevronRight,
  UserCheck,
  Search,
  Filter,
  Check,
  X,
  FileText,
  TrendingUp,
  Plus,
  Trash2,
  Upload,
  Download,
  Eye,
} from 'lucide-react';
import {
  syllabusProgressService,
  CourseModuleDef,
} from '../modules/examination/services/syllabusProgressService';
import { examService } from '../modules/examination/services/examService';

interface StudentRecord {
  id: string;
  name: string;
  course_name?: string;
  batch?: string;
}

export const ModuleTestControlPage: React.FC = () => {
  const [coursesList, setCoursesList] = useState<any[]>([]);
  const [selectedCourseName, setSelectedCourseName] = useState<string>('');
  const [selectedBatch, setSelectedBatch] = useState<string>('All Batches');
  const [loading, setLoading] = useState(true);

  // Mentor module test enablement state
  const [testControls, setTestControls] = useState<
    Record<string, { isTestEnabled: boolean; enabledAt?: string; passPercentage: number; testTitle?: string }>
  >({});

  // Student manual score entry modal state
  const [scoreModalStudent, setScoreModalStudent] = useState<{ student: StudentRecord; module: CourseModuleDef } | null>(null);
  const [manualScoreInput, setManualScoreInput] = useState<number>(75);

  // Enrolled students list
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');

  // Toast message
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Manual Add / Delete Module state
  const [showAddModuleModal, setShowAddModuleModal] = useState(false);
  const [newModName, setNewModName] = useState('');
  const [newModTopic, setNewModTopic] = useState('Python');
  const [newModDesc, setNewModDesc] = useState('');
  const [newModDuration, setNewModDuration] = useState(30);
  const [newModQuestions, setNewModQuestions] = useState(20);
  const [modulesVersion, setModulesVersion] = useState(0);

  // Bulk Questions Upload Management per module (.csv, .pdf, .docx, .txt)
  const [manageQuestionsMod, setManageQuestionsMod] = useState<CourseModuleDef | null>(null);
  const [manualQuestionsList, setManualQuestionsList] = useState<any[]>([]);
  const [isUploadingQuestions, setIsUploadingQuestions] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewFormat, setPreviewFormat] = useState<'none' | 'word' | 'csv'>('none');
  const [showPreviewContent, setShowPreviewContent] = useState(false);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  const toggleSelectQuestion = (qId: string) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]
    );
  };

  const toggleSelectAllQuestions = () => {
    if (selectedQuestionIds.length === manualQuestionsList.length) {
      setSelectedQuestionIds([]);
    } else {
      setSelectedQuestionIds(manualQuestionsList.map((q) => q.id));
    }
  };

  const handleBulkDeleteQuestions = () => {
    if (!manageQuestionsMod || selectedQuestionIds.length === 0) return;
    const updated = manualQuestionsList.filter((q) => !selectedQuestionIds.includes(q.id));
    setManualQuestionsList(updated);
    setSelectedQuestionIds([]);
    try {
      localStorage.setItem(`wegrow_manual_module_questions_${manageQuestionsMod.id}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
    showToast(`Deleted ${selectedQuestionIds.length} selected question(s)`);
  };

  const handleClearAllQuestions = () => {
    if (!manageQuestionsMod || manualQuestionsList.length === 0) return;
    setManualQuestionsList([]);
    setSelectedQuestionIds([]);
    try {
      localStorage.removeItem(`wegrow_manual_module_questions_${manageQuestionsMod.id}`);
    } catch {
      // ignore
    }
    showToast('Cleared all manual questions for this module');
  };

  // Module Test Timer & Question Count Overrides per module
  const [moduleOverrides, setModuleOverrides] = useState<
    Record<string, { duration?: number; questionCount?: number }>
  >({});

  useEffect(() => {
    if (!selectedCourseName) return;
    try {
      const raw = localStorage.getItem(`wegrow_module_test_overrides_${selectedCourseName}`);
      setModuleOverrides(raw ? JSON.parse(raw) : {});
    } catch {
      setModuleOverrides({});
    }
  }, [selectedCourseName]);

  const handleUpdateModuleOverride = (
    modId: string,
    field: 'duration' | 'questionCount',
    value: number
  ) => {
    if (!selectedCourseName) return;
    const updated = {
      ...moduleOverrides,
      [modId]: {
        ...(moduleOverrides[modId] || {}),
        [field]: value,
      },
    };
    setModuleOverrides(updated);
    try {
      localStorage.setItem(`wegrow_module_test_overrides_${selectedCourseName}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const openManageQuestions = (mod: CourseModuleDef) => {
    setManageQuestionsMod(mod);
    setUploadError(null);
    try {
      const saved = JSON.parse(localStorage.getItem(`wegrow_manual_module_questions_${mod.id}`) || '[]');
      setManualQuestionsList(Array.isArray(saved) ? saved : []);
    } catch {
      setManualQuestionsList([]);
    }
  };

  const parseCsvRow = (row: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const parseQuestionsFromRawText = (rawText: string, topic: string): any[] => {
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed: any[] = [];
    let currentQ: any = null;

    const flushQuestion = () => {
      if (currentQ && currentQ.question_text && currentQ.options.length >= 2) {
        parsed.push({
          id: `file-q-${Date.now()}-${parsed.length}`,
          type: 'mcq',
          question_text: currentQ.question_text,
          options: currentQ.options.slice(0, 4),
          correct_answer: currentQ.correct_answer ?? 0,
          marks: currentQ.marks || 5,
          topic: topic || 'General',
          difficulty: 'medium',
        });
      }
      currentQ = null;
    };

    for (const line of lines) {
      const qMatch = line.match(/^(?:Q?\d+[\.\)]\s*|Question\s*\d*[:\.\)]\s*)(.+)/i);
      const optMatch = line.match(/^([A-Da-d])[\.\)]\s*(.+)/);
      const ansMatch = line.match(/^(?:Answer|Ans|Correct(?:\s*Answer)?)[\s:]*([A-Da-d1-4])/i);
      const marksMatch = line.match(/^Marks?[\s:]*(\d+)/i);

      if (qMatch && !optMatch) {
        flushQuestion();
        currentQ = { question_text: qMatch[1].trim(), options: [], correct_answer: 0, marks: 5 };
      } else if (optMatch && currentQ) {
        currentQ.options.push(optMatch[2].trim());
      } else if (ansMatch && currentQ) {
        const val = ansMatch[1].toUpperCase();
        const idxMap: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
        currentQ.correct_answer = idxMap[val] ?? 0;
      } else if (marksMatch && currentQ) {
        currentQ.marks = Number(marksMatch[1]) || 5;
      } else if (currentQ && currentQ.options.length === 0) {
        currentQ.question_text += ' ' + line;
      }
    }
    flushQuestion();
    return parsed;
  };

  const handleBulkQuestionFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !manageQuestionsMod) return;
    e.target.value = '';

    setIsUploadingQuestions(true);
    setUploadError(null);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      let importedQuestions: any[] = [];

      if (ext === 'csv') {
        const text = await file.text();
        const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
        const startIdx = rows[0]?.toLowerCase().includes('question') ? 1 : 0;
        for (let i = startIdx; i < rows.length; i++) {
          const cols = parseCsvRow(rows[i]);
          if (cols.length < 3 || !cols[0]) continue;
          const options = [cols[1], cols[2], cols[3], cols[4]].filter((o) => o && o.trim() !== '');
          if (options.length < 2) continue;
          const rawAns = (cols[5] || 'A').trim().toUpperCase();
          const idxMap: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
          const correctIdx = idxMap[rawAns] ?? Math.max(0, options.findIndex((o) => o.toUpperCase() === rawAns));
          importedQuestions.push({
            id: `csv-q-${Date.now()}-${i}`,
            type: 'mcq',
            question_text: cols[0],
            options,
            correct_answer: correctIdx,
            marks: Number(cols[6]) || 5,
            topic: manageQuestionsMod.topic || 'General',
            difficulty: 'medium',
          });
        }
      } else if (ext === 'docx' || ext === 'doc') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        importedQuestions = parseQuestionsFromRawText(result.value, manageQuestionsMod.topic || 'General');
      } else if (ext === 'pdf') {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          fullText += content.items.map((item: any) => item.str || '').join(' ') + '\n';
        }
        importedQuestions = parseQuestionsFromRawText(fullText, manageQuestionsMod.topic || 'General');
      } else if (ext === 'txt') {
        const text = await file.text();
        importedQuestions = parseQuestionsFromRawText(text, manageQuestionsMod.topic || 'General');
      } else {
        throw new Error('Unsupported file format. Please upload a .csv, .pdf, .docx, or .txt file.');
      }

      if (importedQuestions.length === 0) {
        throw new Error('No valid MCQ questions found in the uploaded file.');
      }

      const updated = [...manualQuestionsList, ...importedQuestions];
      setManualQuestionsList(updated);
      localStorage.setItem(`wegrow_manual_module_questions_${manageQuestionsMod.id}`, JSON.stringify(updated));
      showToast(`Imported ${importedQuestions.length} MCQ questions from ${file.name}`);
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to parse questions from file.');
    } finally {
      setIsUploadingQuestions(false);
    }
  };

  const handleDownloadWordTemplate = async () => {
    const doc = new Document({
      sections: [
        {
          properties: {},
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: 'Module Test Questions Template (Word Format)', bold: true, size: 28 }),
              ],
            }),
            new Paragraph({ text: '' }),
            new Paragraph({ text: '1. What does HTML stand for?' }),
            new Paragraph({ text: 'A. Hyper Text Markup Language' }),
            new Paragraph({ text: 'B. High Text Machine Language' }),
            new Paragraph({ text: 'C. Hyperlinks and Text Markup Language' }),
            new Paragraph({ text: 'D. Home Tool Markup Language' }),
            new Paragraph({ text: 'Answer: A' }),
            new Paragraph({ text: 'Marks: 5' }),
            new Paragraph({ text: '' }),
            new Paragraph({ text: '2. Which tag is used to create a paragraph in HTML?' }),
            new Paragraph({ text: 'A. <h1>' }),
            new Paragraph({ text: 'B. <p>' }),
            new Paragraph({ text: 'C. <div>' }),
            new Paragraph({ text: 'D. <span>' }),
            new Paragraph({ text: 'Answer: B' }),
            new Paragraph({ text: 'Marks: 5' }),
          ],
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Module_Test_Questions_Template.docx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsvTemplate = () => {
    const csvContent = [
      'Question,Option A,Option B,Option C,Option D,Correct Answer,Marks',
      '"What does HTML stand for?","Hyper Text Markup Language","High Text Machine Language","Hyperlinks and Text Markup Language","Home Tool Markup Language",A,5',
      '"Which tag is used to create a paragraph in HTML?","<h1>","<p>","<div>","<span>",B,5',
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Module_Test_Questions_Template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteManualQuestion = (qId: string) => {
    if (!manageQuestionsMod) return;
    const updated = manualQuestionsList.filter((q) => q.id !== qId);
    setManualQuestionsList(updated);
    try {
      localStorage.setItem(`wegrow_manual_module_questions_${manageQuestionsMod.id}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
    showToast('Question deleted from module test');
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // 1. Load course catalog and student directory
  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const catalog = await syllabusProgressService.getAllCoursesSyllabusAsync();
        setCoursesList(catalog);
        if (catalog.length > 0) {
          setSelectedCourseName(catalog[0].course_name);
        }

        // Load imported students
        try {
          const res = await fetch('/data/imported_students.json');
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              setStudents(
                data.map((s: any) => ({
                  id: s.id || s.student_code || s._id,
                  name: s.student_name || s.name,
                  course_name: s.course_name,
                  batch: s.batch || 'Batch 1 (Morning)',
                }))
              );
            }
          }
        } catch (e) {
          console.warn('Could not load students', e);
        }
      } catch (err) {
        console.error('Failed to init Module Test Control', err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // 2. Fetch module test controls for selected course & batch
  const refreshTestControls = () => {
    if (!selectedCourseName) return;
    const controls = syllabusProgressService.getBatchModuleTestControl(selectedCourseName, selectedBatch);
    setTestControls({ ...controls });
  };

  useEffect(() => {
    refreshTestControls();
  }, [selectedCourseName, selectedBatch]);

  // Selected course details
  const currentCourse = useMemo(() => {
    return coursesList.find((c) => c.course_name === selectedCourseName);
  }, [coursesList, selectedCourseName]);

  // Modules of selected course (use syllabus modules from catalog first, fallback to service, plus custom add/delete)
  const courseModules = useMemo(() => {
    const baseModules: CourseModuleDef[] =
      currentCourse?.modules && Array.isArray(currentCourse.modules) && currentCourse.modules.length > 0
        ? currentCourse.modules
        : syllabusProgressService.getModulesForCourse(selectedCourseName);

    let customAdded: CourseModuleDef[] = [];
    let deletedIds: string[] = [];
    try {
      const addedRaw = localStorage.getItem(`wegrow_custom_modules_${selectedCourseName}`);
      if (addedRaw) customAdded = JSON.parse(addedRaw);
      const delRaw = localStorage.getItem(`wegrow_deleted_modules_${selectedCourseName}`);
      if (delRaw) deletedIds = JSON.parse(delRaw);
    } catch {
      // ignore storage errors
    }

    const deletedSet = new Set(deletedIds);
    return [...baseModules, ...customAdded]
      .filter((m) => !deletedSet.has(m.id))
      .map((m, idx) => ({ ...m, moduleNumber: idx + 1 }));
  }, [currentCourse, selectedCourseName, modulesVersion]);

  const handleAddCustomModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseName || !newModName.trim()) return;

    const newMod: CourseModuleDef = {
      id: `custom-mod-${Date.now()}`,
      moduleNumber: courseModules.length + 1,
      moduleName: newModName.trim(),
      topic: newModTopic.trim() || 'General',
      description: newModDesc.trim() || `Module assessment covering ${newModName.trim()}.`,
      suggestedDuration: Number(newModDuration) || 30,
      suggestedQuestions: Number(newModQuestions) || 20,
    };

    try {
      const key = `wegrow_custom_modules_${selectedCourseName}`;
      const existing: CourseModuleDef[] = JSON.parse(localStorage.getItem(key) || '[]');
      existing.push(newMod);
      localStorage.setItem(key, JSON.stringify(existing));
    } catch {
      // ignore
    }

    setModulesVersion((v) => v + 1);
    setNewModName('');
    setNewModDesc('');
    setShowAddModuleModal(false);
    showToast(`Added "${newMod.moduleName}" to ${selectedCourseName}`);
  };

  const handleDeleteModule = (mod: CourseModuleDef) => {
    if (!selectedCourseName) return;
    try {
      const customKey = `wegrow_custom_modules_${selectedCourseName}`;
      const existingCustom: CourseModuleDef[] = JSON.parse(localStorage.getItem(customKey) || '[]');
      const isCustom = existingCustom.some((m) => m.id === mod.id);
      if (isCustom) {
        localStorage.setItem(customKey, JSON.stringify(existingCustom.filter((m) => m.id !== mod.id)));
      } else {
        const delKey = `wegrow_deleted_modules_${selectedCourseName}`;
        const deleted: string[] = JSON.parse(localStorage.getItem(delKey) || '[]');
        if (!deleted.includes(mod.id)) {
          deleted.push(mod.id);
          localStorage.setItem(delKey, JSON.stringify(deleted));
        }
      }
    } catch {
      // ignore
    }
    setModulesVersion((v) => v + 1);
    showToast(`Removed "${mod.moduleName}" from ${selectedCourseName}`);
  };

  // Filter students enrolled in current course
  const enrolledStudents = useMemo(() => {
    if (!selectedCourseName) return [];
    const term = studentSearchTerm.toLowerCase();
    const cleanCourse = selectedCourseName.toLowerCase().replace(/[^a-z0-9]/g, '');

    return students.filter((s) => {
      const sCourse = (s.course_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const matchesCourse = sCourse.includes(cleanCourse) || cleanCourse.includes(sCourse) || s.course_name === selectedCourseName;
      const matchesSearch = !term || s.name.toLowerCase().includes(term) || s.id.toLowerCase().includes(term);
      const matchesBatch = selectedBatch === 'All Batches' || s.batch === selectedBatch;
      return matchesCourse && matchesSearch && matchesBatch;
    });
  }, [students, selectedCourseName, studentSearchTerm, selectedBatch]);

  // Fallback demo students if no students enrolled in this course
  const displayedStudents = useMemo(() => {
    if (enrolledStudents.length > 0) return enrolledStudents;
    return [
      { id: 'STU-101', name: 'Rahul Kumar', course_name: selectedCourseName, batch: 'Batch 1 (Morning)' },
      { id: 'STU-102', name: 'Priya Sharma', course_name: selectedCourseName, batch: 'Batch 1 (Morning)' },
      { id: 'STU-103', name: 'Gopika V', course_name: selectedCourseName, batch: 'Batch 2 (Evening)' },
      { id: 'STU-104', name: 'Vigneshwaran M', course_name: selectedCourseName, batch: 'Batch 1 (Morning)' },
    ];
  }, [enrolledStudents, selectedCourseName]);

  // Toggle module test enabled checkbox
  const handleToggleModuleTest = (mod: CourseModuleDef) => {
    const isCurrentlyEnabled = !!testControls[mod.id]?.isTestEnabled;
    const newStatus = !isCurrentlyEnabled;

    syllabusProgressService.toggleBatchModuleTest(
      selectedCourseName,
      selectedBatch,
      mod.id,
      newStatus,
      60,
      `${mod.moduleName} Assessment`
    );

    refreshTestControls();

    if (newStatus) {
      showToast(`✅ Test for "${mod.moduleName}" is now ENABLED for students!`);
    } else {
      showToast(`🔒 Test for "${mod.moduleName}" disabled for students.`);
    }
  };

  // Mentor force unlock next module for a student
  const handleForceUnlock = (studentId: string, studentName: string, nextMod: CourseModuleDef) => {
    syllabusProgressService.overrideUnlockModule(studentId, selectedCourseName, nextMod.id);
    showToast(`🔓 Manually unlocked "${nextMod.moduleName}" for ${studentName}!`);
    // Re-render
    setStudents((prev) => [...prev]);
  };

  // Mentor record manual offline test score
  const handleSaveManualScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreModalStudent) return;
    const { student, module } = scoreModalStudent;
    const res = syllabusProgressService.recordStudentTestResult(
      student.id,
      selectedCourseName,
      module.id,
      manualScoreInput,
      60
    );

    if (res.isPassed) {
      showToast(`🎉 ${student.name} passed with ${manualScoreInput}%! Next module has been UNLOCKED.`);
    } else {
      showToast(`❌ ${student.name} scored ${manualScoreInput}% (Fail < 60%). Next module remains locked.`);
    }
    setScoreModalStudent(null);
    setStudents((prev) => [...prev]);
  };

  const enabledCount = Object.values(testControls).filter((c) => c.isTestEnabled).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-gradient-to-r from-indigo-900/90 via-slate-900 to-slate-900 text-white rounded-3xl border border-indigo-800/40 shadow-xl relative overflow-hidden">
        <div className="space-y-2 z-10">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
              Mentor Examination Console
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              Mastery-Gated Progression
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-indigo-400" />
            <span>Module Test Control & Student Progression</span>
          </h1>
        </div>

        {/* Global Stats Badges */}
        <div className="flex items-center gap-3 shrink-0 z-10">
          <div className="p-3 bg-white/5 border border-white/10 rounded-2xl text-center min-w-[90px]">
            <span className="text-[10px] font-bold text-indigo-300 block">Course Modules</span>
            <span className="text-lg font-black text-white">{courseModules.length}</span>
          </div>
          <div className="p-3 bg-white/5 border border-white/10 rounded-2xl text-center min-w-[90px]">
            <span className="text-[10px] font-bold text-emerald-300 block">Tests Enabled</span>
            <span className="text-lg font-black text-emerald-400">{enabledCount}</span>
          </div>
        </div>
      </div>

      {/* Filter / Course & Batch Selector Bar */}
      <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Course Selector */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">Select Course:</label>
            <select
              value={selectedCourseName}
              onChange={(e) => setSelectedCourseName(e.target.value)}
              className="w-full sm:w-64 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {coursesList.map((c) => (
                <option key={c.id || c.course_name} value={c.course_name}>
                  {c.course_name}
                </option>
              ))}
            </select>
          </div>

          {/* Batch Selector */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 block mb-1">Select Batch:</label>
            <select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All Batches">All Batches</option>
              <option value="Batch 1 (Morning)">Batch 1 (Morning)</option>
              <option value="Batch 2 (Evening)">Batch 2 (Evening)</option>
              <option value="Weekend Batch">Weekend Batch</option>
            </select>
          </div>
        </div>

        {/* Policy Information Pill */}
        <div className="p-2.5 px-3.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
          <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="font-semibold">
            Pass Rule: <strong className="font-black text-indigo-700 dark:text-indigo-300">&ge; 60%</strong> required to unlock next module
          </span>
        </div>
      </div>

      {/* Main Section 1: Modules & Test Enablement Table (The Checkbox View) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              <span>Module Curriculum & Test Enablement</span>
            </h2>
            <p className="text-xs text-slate-500">
              Tick the checkbox in front of each module to activate its test for the students of {selectedBatch}.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-bold px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {courseModules.length} Modules in {selectedCourseName}
            </span>
            <button
              type="button"
              onClick={() => setShowAddModuleModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Module</span>
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {courseModules.map((mod, idx) => {
            const isEnabled = !!testControls[mod.id]?.isTestEnabled;
            const nextMod = courseModules[idx + 1];

            return (
              <div
                key={mod.id || idx}
                className={`py-4 transition-all rounded-2xl p-4 my-2 border ${
                  isEnabled
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60 shadow-2xs'
                    : 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Checkbox + Module Info */}
                  <div className="flex items-start gap-3.5">
                    {/* The Checkbox (Primary Request) */}
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleTest(mod)}
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                          isEnabled
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent hover:border-indigo-400'
                        }`}
                        title={isEnabled ? 'Click to disable test' : 'Click to enable test for students'}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-5 h-5 rounded-md bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center">
                          {mod.moduleNumber || idx + 1}
                        </span>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">
                          {mod.moduleName}
                        </h3>
                        {mod.topic && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                            {mod.topic}
                          </span>
                        )}
                        {isEnabled ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1">
                            <CheckCircle className="w-3 h-3" />
                            <span>TEST LIVE FOR STUDENTS</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            Test Disabled
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {mod.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-1.5">
                        {/* Timer & Question Count Override */}
                        <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5">
                          <Clock className="w-3 h-3 text-indigo-500" />
                          <span>Timer:</span>
                          <input
                            type="number"
                            min={5}
                            max={180}
                            value={moduleOverrides[mod.id]?.duration ?? mod.suggestedDuration ?? 30}
                            onChange={(e) =>
                              handleUpdateModuleOverride(mod.id, 'duration', Math.max(5, Number(e.target.value) || 30))
                            }
                            className="w-11 text-center font-bold text-slate-800 dark:text-slate-200 bg-transparent focus:outline-none border-b border-slate-300 dark:border-slate-600"
                            title="Override test duration in minutes"
                          />
                          <span>mins</span>
                        </div>

                        <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5">
                          <FileText className="w-3 h-3 text-indigo-500" />
                          <span>Questions:</span>
                          <input
                            type="number"
                            min={5}
                            max={100}
                            value={moduleOverrides[mod.id]?.questionCount ?? mod.suggestedQuestions ?? 20}
                            onChange={(e) =>
                              handleUpdateModuleOverride(
                                mod.id,
                                'questionCount',
                                Math.max(5, Number(e.target.value) || 20)
                              )
                            }
                            className="w-10 text-center font-bold text-slate-800 dark:text-slate-200 bg-transparent focus:outline-none border-b border-slate-300 dark:border-slate-600"
                            title="Override question count"
                          />
                        </div>

                        {nextMod && (
                          <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
                            <Unlock className="w-3 h-3" />
                            <span>Passing unlocks Module {nextMod.moduleNumber || idx + 2}</span>
                          </span>
                        )}
                      </div>

                      {/* Per-Module Student Attempt & Retake Analytics */}
                      {(() => {
                        const modAttempts = examService
                          .getAllAttempts()
                          .filter(
                            (a) =>
                              a.test_id === `mod-assessment-${mod.id}` &&
                              (a.status === 'submitted' || a.status === 'disqualified')
                          );
                        if (modAttempts.length === 0) return null;
                        const passedAttempts = modAttempts.filter((a) => a.is_passed || (a.score_percentage || 0) >= 60);
                        const passRate = Math.round((passedAttempts.length / modAttempts.length) * 100);
                        const avgScore = Math.round(
                          modAttempts.reduce((sum, a) => sum + (a.score_percentage || 0), 0) / modAttempts.length
                        );
                        const uniquePassedStudents = new Set(passedAttempts.map((a) => a.student_id)).size;
                        const avgAttemptsToPass =
                          uniquePassedStudents > 0
                            ? (modAttempts.length / uniquePassedStudents).toFixed(1)
                            : modAttempts.length.toFixed(1);

                        return (
                          <div className="flex flex-wrap items-center gap-2 pt-1.5 text-[10px] font-bold">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              Attempts: {modAttempts.length}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Pass Rate: {passRate}%
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              Avg Score: {avgScore}%
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              Avg Attempts to Pass: {avgAttemptsToPass}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Right: Quick Launch / Enable Button */}
                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                    <button
                      type="button"
                      onClick={() => handleToggleModuleTest(mod)}
                      className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95 ${
                        isEnabled
                          ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                      }`}
                    >
                      {isEnabled ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Turn Off Test</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Enable Test for Students</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openManageQuestions(mod)}
                      title="Manually add or delete questions for this module test"
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Questions</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteModule(mod)}
                      title={`Delete ${mod.moduleName}`}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 transition cursor-pointer active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Section 2: Student Mastery & Sequential Progression Matrix */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-600" />
              <span>Student Module Mastery & Unlock Tracker</span>
            </h2>
            <p className="text-xs text-slate-500">
              Real-time progression: A student can only advance to the next module when they achieve &ge; 60% on the current module's test.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Filter student name/ID..."
              value={studentSearchTerm}
              onChange={(e) => setStudentSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Student Progression Matrix Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-400 tracking-wider">
                <th className="py-3 px-3">Student</th>
                <th className="py-3 px-3">Batch</th>
                <th className="py-3 px-3">Active Module</th>
                <th className="py-3 px-3">Module Tests & Progression</th>
                <th className="py-3 px-3 text-right">Mentor Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
              {displayedStudents.map((stu) => {
                const mastery = syllabusProgressService.getStudentModuleMastery(stu.id, selectedCourseName);

                // Find highest unlocked module index
                let highestUnlockedIdx = 0;
                courseModules.forEach((m, mIdx) => {
                  const check = syllabusProgressService.isModuleUnlockedForStudent(stu.id, selectedCourseName, mIdx, courseModules);
                  if (check.isUnlocked) highestUnlockedIdx = mIdx;
                });

                const activeModule = courseModules[highestUnlockedIdx] || courseModules[0];
                const nextModToUnlock = courseModules[highestUnlockedIdx + 1];

                return (
                  <tr key={stu.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3.5 px-3">
                      <span className="font-bold text-slate-900 dark:text-white block">{stu.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{stu.id}</span>
                    </td>

                    <td className="py-3.5 px-3 text-slate-500">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                        {stu.batch || selectedBatch}
                      </span>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-[10px] font-black flex items-center justify-center border border-indigo-200 dark:border-indigo-800">
                          {activeModule?.moduleNumber || highestUnlockedIdx + 1}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
                          {activeModule?.moduleName}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {courseModules.slice(0, 6).map((m, mIdx) => {
                          const isUnlocked = mIdx <= highestUnlockedIdx;
                          const modMastery = mastery[m.id];
                          const hasPassed = modMastery?.testPassed;
                          const isEnabledByMentor = !!testControls[m.id]?.isTestEnabled;

                          if (hasPassed) {
                            return (
                              <span
                                key={m.id}
                                className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1"
                                title={`Module ${m.moduleNumber}: Passed with ${modMastery.score || 85}%`}
                              >
                                <Check className="w-3 h-3" />
                                <span>M{m.moduleNumber || mIdx + 1} ({modMastery.score || 85}%)</span>
                              </span>
                            );
                          }

                          if (isUnlocked) {
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setScoreModalStudent({ student: stu, module: m });
                                  setManualScoreInput(75);
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                                  isEnabledByMentor
                                    ? 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300'
                                    : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200'
                                }`}
                                title="Click to record offline or mentor test score"
                              >
                                <span>M{m.moduleNumber || mIdx + 1}</span>
                                <span>{isEnabledByMentor ? '⚡ Live' : 'Study'}</span>
                              </button>
                            );
                          }

                          return (
                            <span
                              key={m.id}
                              className="px-2 py-0.5 rounded-lg text-[10px] font-medium bg-slate-100 dark:bg-slate-800/60 text-slate-400 border border-slate-200 dark:border-slate-800 flex items-center gap-1 opacity-70"
                              title={`Module ${m.moduleNumber} is Locked until previous test is passed`}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              <span>M{m.moduleNumber || mIdx + 1}</span>
                            </span>
                          );
                        })}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      {nextModToUnlock ? (
                        <button
                          type="button"
                          onClick={() => handleForceUnlock(stu.id, stu.name, nextModToUnlock)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                          title={`Manually unlock Module ${nextModToUnlock.moduleNumber}`}
                        >
                          🔓 Force Unlock M{nextModToUnlock.moduleNumber || highestUnlockedIdx + 2}
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          All Modules Unlocked
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>


      {/* Manual Score Recording Modal */}
      {scoreModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Record Module Test Score
              </h3>
              <button
                onClick={() => setScoreModalStudent(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-3">
              Record assessment score for <strong className="text-slate-800 dark:text-slate-200">{scoreModalStudent.student.name}</strong> on <strong className="text-indigo-600 dark:text-indigo-400">{scoreModalStudent.module.moduleName}</strong>.
            </p>

            <form onSubmit={handleSaveManualScore} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Test Score Percentage (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={manualScoreInput}
                  onChange={(e) => setManualScoreInput(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center"
                />
                <span className="text-[11px] text-slate-400 block mt-1 text-center">
                  {manualScoreInput >= 60 ? '🟢 Pass (Next module will automatically unlock)' : '🔴 Fail (< 60%, next module remains locked)'}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setScoreModalStudent(null)}
                  className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs transition cursor-pointer"
                >
                  Save Score & Evaluate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Add Module Modal */}
      {showAddModuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Add Module to {selectedCourseName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModuleModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomModule} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Module Name *
                </label>
                <input
                  type="text"
                  required
                  value={newModName}
                  onChange={(e) => setNewModName(e.target.value)}
                  placeholder="e.g., Module 8: Deployment & Docker"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Topic / Subject
                </label>
                <input
                  type="text"
                  value={newModTopic}
                  onChange={(e) => setNewModTopic(e.target.value)}
                  placeholder="e.g., Python, Java, React"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newModDesc}
                  onChange={(e) => setNewModDesc(e.target.value)}
                  placeholder="Topics covered in this module..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={newModDuration}
                    onChange={(e) => setNewModDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Questions Count
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={newModQuestions}
                    onChange={(e) => setNewModQuestions(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModuleModal(false)}
                  className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs transition cursor-pointer"
                >
                  Add Module
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Module Test Questions Modal */}
      {manageQuestionsMod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Manage Questions: {manageQuestionsMod.moduleName}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Manually add or delete MCQ questions for this module test.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManageQuestionsMod(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bulk File Upload (.csv, .pdf, .docx, .txt) */}
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border-2 border-dashed border-indigo-200 dark:border-indigo-800/70 space-y-3 text-center">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-300">
                  Upload Questions from File (.CSV, .PDF, .DOCX, .TXT)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Import MCQ questions directly from a CSV spreadsheet, Word document (.docx), or PDF file.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm transition cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploadingQuestions ? 'Importing Questions...' : 'Choose CSV / PDF / Word File'}</span>
                <input
                  type="file"
                  accept=".csv,.pdf,.docx,.doc,.txt"
                  disabled={isUploadingQuestions}
                  onChange={handleBulkQuestionFileUpload}
                  className="hidden"
                />
              </label>

              {uploadError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                  {uploadError}
                </div>
              )}

              {/* Downloadable Sample Format Templates (Click asks Preview or Download) */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewFormat((p) => (p === 'word' ? 'none' : 'word'));
                    setShowPreviewContent(false);
                  }}
                  className={`px-3.5 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer ${
                    previewFormat === 'word'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Word Format (.docx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewFormat((p) => (p === 'csv' ? 'none' : 'csv'));
                    setShowPreviewContent(false);
                  }}
                  className={`px-3.5 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer ${
                    previewFormat === 'csv'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Google Sheet / CSV Format (.csv)</span>
                </button>
              </div>

              {/* Action Choice & Live Preview Modal */}
              {previewFormat !== 'none' && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
                  <div className="w-full max-w-lg p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-left space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <FileText className={`w-5 h-5 ${previewFormat === 'word' ? 'text-indigo-600' : 'text-emerald-600'}`} />
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">
                          {previewFormat === 'word' ? 'Word Format (.docx)' : 'Google Sheet / CSV Format (.csv)'}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFormat('none');
                          setShowPreviewContent(false);
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {!showPreviewContent ? (
                      <div className="py-2 space-y-4 text-center">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Would you like to preview the format or download the editable template file?
                        </p>
                        <div className="flex items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => setShowPreviewContent(true)}
                            className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center gap-2 transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (previewFormat === 'word') handleDownloadWordTemplate();
                              else handleDownloadCsvTemplate();
                            }}
                            className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 shadow-sm transition cursor-pointer ${
                              previewFormat === 'word'
                                ? 'bg-indigo-600 hover:bg-indigo-500'
                                : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                          >
                            <Download className="w-4 h-4" />
                            <span>{previewFormat === 'word' ? 'Download .docx' : 'Download .csv'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {previewFormat === 'word' ? (
                          <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 font-mono whitespace-pre-wrap leading-relaxed">
{`1. What does HTML stand for?
A. Hyper Text Markup Language
B. High Text Machine Language
C. Hyperlinks and Text Markup Language
D. Home Tool Markup Language
Answer: A
Marks: 5`}
                          </pre>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                            <table className="w-full text-[10px] border-collapse">
                              <thead>
                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Question</th>
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Option A</th>
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Option B</th>
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Option C</th>
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Option D</th>
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Correct Answer</th>
                                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Marks</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="text-slate-600 dark:text-slate-400">
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">What does HTML stand for?</td>
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Hyper Text Markup Language</td>
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">High Text Machine Language</td>
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Hyperlinks Text</td>
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">Home Tool</td>
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5 font-bold">A</td>
                                  <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">5</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}
                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setShowPreviewContent(false)}
                            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
                          >
                            Back
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (previewFormat === 'word') handleDownloadWordTemplate();
                              else handleDownloadCsvTemplate();
                            }}
                            className={`px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer ${
                              previewFormat === 'word' ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{previewFormat === 'word' ? 'Download .docx' : 'Download .csv'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Manual Questions List with Bulk Select / Delete / Clear All */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                  Manual Questions Added ({manualQuestionsList.length})
                </h4>
                {manualQuestionsList.length > 0 && (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          manualQuestionsList.length > 0 &&
                          selectedQuestionIds.length === manualQuestionsList.length
                        }
                        onChange={toggleSelectAllQuestions}
                        className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                      />
                      <span>Select All</span>
                    </label>
                    {selectedQuestionIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleBulkDeleteQuestions}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete Selected ({selectedQuestionIds.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleClearAllQuestions}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-bold cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                )}
              </div>
              {manualQuestionsList.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                  No manual questions added yet. Upload a file above or use the automatic question bank.
                </p>
              ) : (
                manualQuestionsList.map((mq, idx) => (
                  <div
                    key={mq.id}
                    className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 ${
                      selectedQuestionIds.includes(mq.id)
                        ? 'bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-400'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedQuestionIds.includes(mq.id)}
                        onChange={() => toggleSelectQuestion(mq.id)}
                        className="mt-1 w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer shrink-0"
                      />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Q{idx + 1}. {mq.question_text}
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                          {(mq.options || []).map((opt: string, oIdx: number) => (
                            <span
                              key={oIdx}
                              className={`px-2 py-0.5 rounded-md border ${
                                oIdx === mq.correct_answer
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {String.fromCharCode(65 + oIdx)}. {opt}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteManualQuestion(mq.id)}
                      title="Delete question"
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-3 text-xs font-bold">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
