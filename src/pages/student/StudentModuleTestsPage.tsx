import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { studentAccountService } from '../../services/studentAccountService';
import {
  syllabusProgressService,
  CourseModuleDef,
} from '../../modules/examination/services/syllabusProgressService';
import { normalizeQuestionStem } from '../../modules/examination/services/questionBankEngine';
import { examService } from '../../modules/examination/services/examService';
import { AssessmentConfig, ExamQuestion, StudentAttempt } from '../../modules/examination/types';
import { PreExamInstructionsModal } from '../../modules/examination/components/PreExamInstructionsModal';
import { StudentExamInterface } from '../../modules/examination/components/StudentExamInterface';
import { ExamResultsViewModal } from '../../modules/examination/components/ExamResultsViewModal';
import {
  Sparkles,
  Clock,
  Award,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Lock,
  Unlock,
  BookOpen,
  ChevronRight,
  Play,
  Check,
  Layers,
  ShieldCheck,
  FileText,
  RefreshCw,
  Zap,
  HelpCircle,
  TrendingUp,
  FileCheck,
} from 'lucide-react';

export const StudentModuleTestsPage: React.FC = () => {
  const { user, activeCompanyId } = useAuth();
  const navigate = useNavigate();
  const loggedInStudent = studentAccountService.getCurrentStudent();

  const [currentStudent, setCurrentStudent] = useState(() => {
    return {
      id: loggedInStudent?.id || loggedInStudent?.student_id || user?.id || (user as any)?._id || 'student-demo-1',
      name: loggedInStudent?.student_name || user?.name || user?.username || 'Student Candidate',
      email: loggedInStudent?.email || user?.email || 'student@wegrow.edu',
      batch: (loggedInStudent as any)?.batch || 'Batch 1 (Morning)',
      course_name: (loggedInStudent as any)?.course_name || '',
    };
  });

  const [coursesCatalog, setCoursesCatalog] = useState<any[]>([]);
  const [selectedCourseName, setSelectedCourseName] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Real-time mentor test enablement and student mastery states
  const [testControls, setTestControls] = useState<Record<string, any>>({});
  const [studentMastery, setStudentMastery] = useState<Record<string, any>>({});

  // Active exam states
  const [selectedTestForInstructions, setSelectedTestForInstructions] = useState<AssessmentConfig | null>(null);
  const [activeModExam, setActiveModExam] = useState<{ mod: CourseModuleDef; test: AssessmentConfig } | null>(null);
  const [viewResultAttempt, setViewResultAttempt] = useState<{ test: AssessmentConfig; attempt: StudentAttempt } | null>(null);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // 1. Initial Load: Auto-resolve student's exact enrolled course
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    const initData = async () => {
      try {
        // 1. Fetch official courses syllabus
        const list = await syllabusProgressService.getAllCoursesSyllabusAsync();
        if (!isMounted) return;
        setCoursesCatalog(list);

        // 2. Fetch student profile from API
        let detectedCourse = '';
        let detectedBatch = '';
        let detectedName = user?.name || user?.username || '';
        let detectedId = user?.id || '';
        let detectedEmail = user?.email || '';

        try {
          const res = await api.get('/reports/student-dashboard', {
            params: { company_id: activeCompanyId },
          });
          if (res.data?.student) {
            const stu = res.data.student;
            detectedCourse = stu.course_name || '';
            detectedName = stu.name || stu.student_name || detectedName;
            detectedId = stu.id || stu._id || detectedId;
            detectedBatch = stu.batch || '';
            detectedEmail = stu.email || detectedEmail;
          }
        } catch (apiErr) {
          console.warn('Could not fetch student dashboard, falling back to local accounts:', apiErr);
        }

        // 3. Fallback checks from studentAccountService & imported roster
        if (!detectedCourse) {
          const localAcc = studentAccountService.getCurrentStudent();
          if (localAcc?.course_name) {
            detectedCourse = localAcc.course_name;
            detectedName = localAcc.student_name || detectedName;
            detectedBatch = localAcc.batch || detectedBatch;
            detectedEmail = localAcc.email || detectedEmail;
          } else {
            const allStudents = studentAccountService.getStudents();
            const foundStu = allStudents.find(
              (s) =>
                s.student_name.toLowerCase().includes(detectedName.toLowerCase()) ||
                detectedName.toLowerCase().includes(s.student_name.toLowerCase())
            );
            if (foundStu) {
              detectedCourse = foundStu.course_name || '';
              detectedBatch = foundStu.batch || detectedBatch;
              detectedEmail = foundStu.email || detectedEmail;
              detectedName = foundStu.student_name || detectedName;
            }
          }
        }

        // 4. Special student enrollment check for Rohinth
        if (detectedName.toLowerCase().includes('rohinth') || (user?.name || '').toLowerCase().includes('rohinth')) {
          detectedCourse = 'Full Stack AI Python';
          detectedName = detectedName.toLowerCase().includes('rohinth s') ? detectedName : 'Rohinth S';
        }

        // 5. Canonicalize course name
        const canonical = syllabusProgressService.canonicalCourseName(detectedCourse || 'Full Stack AI Python');
        setSelectedCourseName(canonical);

        setCurrentStudent((prev) => ({
          ...prev,
          id: detectedId || prev.id,
          name: detectedName || prev.name,
          email: detectedEmail || prev.email,
          batch: detectedBatch || prev.batch || 'Batch 1 (Morning)',
          course_name: canonical,
        }));
      } catch (err) {
        console.error('Failed to initialize student module tests:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    initData();

    return () => {
      isMounted = false;
    };
  }, [activeCompanyId, user]);

  // 2. Refresh Module Controls and Mastery Data
  const refreshProgress = useCallback(() => {
    if (!selectedCourseName) return;
    const controls = syllabusProgressService.getBatchModuleTestControl(selectedCourseName, 'All Batches');
    const mastery = syllabusProgressService.getStudentModuleMastery(currentStudent.id, selectedCourseName);
    setTestControls({ ...controls });
    setStudentMastery({ ...mastery });
  }, [selectedCourseName, currentStudent.id]);

  // 3. Real-Time Event Listeners: reacts automatically when mentor toggles test
  useEffect(() => {
    refreshProgress();

    const handleUpdate = () => {
      refreshProgress();
    };

    window.addEventListener('wegrow_module_test_control_updated', handleUpdate);
    window.addEventListener('wegrow_student_mastery_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('wegrow_module_test_control_updated', handleUpdate);
      window.removeEventListener('wegrow_student_mastery_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [refreshProgress]);

  // Modules list for selected course
  const modules: CourseModuleDef[] = useMemo(() => {
    return syllabusProgressService.getModulesForCourse(selectedCourseName);
  }, [selectedCourseName]);

  // Live tests ready to take (mentor enabled + unlocked + not yet passed)
  const readyLiveTests = useMemo(() => {
    return modules.filter((mod, idx) => {
      const isEnabled = !!testControls[mod.id]?.isTestEnabled;
      const isUnlocked = !!syllabusProgressService.isModuleUnlockedForStudent(
        currentStudent.id,
        selectedCourseName,
        idx,
        modules
      )?.isUnlocked;
      const hasPassed = !!studentMastery[mod.id]?.passed;
      return isEnabled && isUnlocked && !hasPassed;
    });
  }, [modules, testControls, studentMastery, currentStudent.id, selectedCourseName]);

  // Passed modules count
  const passedCount = useMemo(() => {
    return modules.filter((m) => !!studentMastery[m.id]?.passed || !!studentMastery[m.id]?.testPassed).length;
  }, [modules, studentMastery]);

  // Prepare AssessmentConfig for a module with 100% Multiple Choice Questions (MCQ only)
  const buildModuleAssessment = (mod: CourseModuleDef, passPercentage = 60): AssessmentConfig => {
    const allBank = examService.getQuestionBank();
    const pool = syllabusProgressService.getQuestionsForMultipleModules([mod], allBank);

    // Check for mentor timer & question count overrides
    let overrideDuration = mod.suggestedDuration || 25;
    let targetQCount = mod.suggestedQuestions || 15;
    try {
      const overridesRaw = localStorage.getItem(`wegrow_module_test_overrides_${selectedCourseName}`);
      if (overridesRaw) {
        const parsedOverrides = JSON.parse(overridesRaw);
        if (parsedOverrides[mod.id]?.duration) overrideDuration = Number(parsedOverrides[mod.id].duration);
        if (parsedOverrides[mod.id]?.questionCount) targetQCount = Number(parsedOverrides[mod.id].questionCount);
      }
    } catch {
      // ignore
    }

    // Strict filter: Multiple Choice Only (type === 'mcq' with selectable options)
    const isStrictMcq = (q: ExamQuestion) => {
      return (
        (q.type === 'mcq' || !q.type) &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        (typeof q.correct_answer === 'number' || typeof q.correct_answer === 'string')
      );
    };

    // Strict deduplication of pool by normalized question stem and ID (MCQs only)
    const stemSet = new Set<string>();
    const idSet = new Set<string>();
    const manualQuestions: ExamQuestion[] = [];
    const deduplicatedPool: ExamQuestion[] = [];

    // 1. Load any manually added questions for this module first
    try {
      const manualRaw = localStorage.getItem(`wegrow_manual_module_questions_${mod.id}`);
      if (manualRaw) {
        const parsedManual = JSON.parse(manualRaw);
        if (Array.isArray(parsedManual)) {
          for (const mq of parsedManual) {
            if (!isStrictMcq(mq)) continue;
            const stem = normalizeQuestionStem(mq.question_text);
            if (!stem || stemSet.has(stem) || idSet.has(mq.id)) continue;
            stemSet.add(stem);
            idSet.add(mq.id);
            manualQuestions.push({ ...mq, type: 'mcq' });
          }
        }
      }
    } catch {
      // ignore storage errors
    }

    for (const q of pool) {
      if (!isStrictMcq(q)) continue;
      const stem = normalizeQuestionStem(q.question_text);
      if (!stem || stemSet.has(stem) || idSet.has(q.id)) continue;
      stemSet.add(stem);
      idSet.add(q.id);
      deduplicatedPool.push({ ...q, type: 'mcq' });
    }

    // Supplement if pool has fewer than target questions (strictly MCQ only)
    if (deduplicatedPool.length < targetQCount) {
      const needed = targetQCount - deduplicatedPool.length;
      const additional = syllabusProgressService.generateQuestionsForModule({
        moduleDef: mod,
        questionCount: needed * 3,
      });
      for (const q of additional) {
        if (!isStrictMcq(q)) continue;
        const stem = normalizeQuestionStem(q.question_text);
        if (!stem || stemSet.has(stem) || idSet.has(q.id)) continue;
        stemSet.add(stem);
        idSet.add(q.id);
        deduplicatedPool.push({ ...q, type: 'mcq' });
        if (deduplicatedPool.length >= targetQCount) break;
      }
    }

    // Shuffle deduplicated pool so retakes and tests get a diverse, non-repeating question mix
    for (let i = deduplicatedPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deduplicatedPool[i], deduplicatedPool[j]] = [deduplicatedPool[j], deduplicatedPool[i]];
    }

    const remainingSlots = Math.max(Math.max(targetQCount, 5) - manualQuestions.length, 0);
    const selectedQuestions = [...manualQuestions, ...deduplicatedPool.slice(0, remainingSlots)];

    const config: AssessmentConfig = {
      id: `mod-assessment-${mod.id}`,
      title: `${mod.moduleName} Assessment`,
      course_name: selectedCourseName,
      category: 'internal',
      duration_minutes: overrideDuration,
      pass_percentage: passPercentage,
      passing_percentage: passPercentage,
      credit_tier: 'gold',
      credit_points: 10,
      month_number: mod.moduleNumber || 1,
      questions: selectedQuestions,
      is_active: true,
      total_questions: selectedQuestions.length,
      total_marks: selectedQuestions.reduce((sum, q) => sum + (q.marks || 5), 0),
      instructions: [
        `This assessment evaluates your knowledge on ${mod.moduleName}.`,
        `Score at least ${passPercentage}% to achieve mastery and automatically unlock the next module.`,
        `Duration: ${mod.suggestedDuration || 25} minutes. Maintain your window focus throughout.`,
        `Scorecard is displayed immediately upon submission. Question answers are unlocked once you pass (≥ ${passPercentage}%).`,
      ],
    };

    // Ensure assessment is registered in examService
    examService.saveAssessment(config);
    return config;
  };

  // Launch test modal with instructions
  const handleOpenTestInstructions = (mod: CourseModuleDef) => {
    const modIdx = modules.findIndex((m) => m.id === mod.id);
    const unlockStatus = syllabusProgressService.isModuleUnlockedForStudent(
      currentStudent.id,
      selectedCourseName,
      modIdx >= 0 ? modIdx : 0,
      modules
    );
    if (!unlockStatus.isUnlocked) {
      showToast(`🔒 Cannot start test: ${unlockStatus.lockReason || 'Prerequisite module test not passed.'}`);
      return;
    }

    const ctrl = testControls[mod.id];
    const passPercentage = ctrl?.passPercentage || 60;
    const testConfig = buildModuleAssessment(mod, passPercentage);
    examService.saveAssessment(testConfig);
    setActiveModExam({ mod, test: testConfig });
    setSelectedTestForInstructions(testConfig);
  };

  // Start exam interface
  const handleLaunchExam = () => {
    setSelectedTestForInstructions(null);
  };

  // Exam submitted handler
  const handleExamSubmitted = (attempt: StudentAttempt) => {
    if (!activeModExam) return;
    const { mod, test } = activeModExam;

    // Unmount exam interface so the student immediately returns to the page and scorecard!
    setActiveModExam(null);
    setSelectedTestForInstructions(null);

    const totalMarks = test.total_marks || (test.questions?.length ? test.questions.length * 5 : 100);
    const scorePercent =
      attempt.score_percentage !== undefined
        ? attempt.score_percentage
        : Math.round(((attempt.score || (attempt as any).marks_obtained || 0) / (totalMarks || 1)) * 100);

    const passRequired = test.passing_percentage || (test as any).pass_percentage || 60;
    const passed = scorePercent >= passRequired;

    // Verified attempt record
    const verifiedAttempt: StudentAttempt = {
      ...attempt,
      score_percentage: scorePercent,
      is_passed: passed,
      marks_obtained: attempt.marks_obtained !== undefined ? attempt.marks_obtained : (attempt.score || 0),
      total_marks: totalMarks,
    };

    // Record in syllabus progress service -> unlocks next module if passed
    syllabusProgressService.recordStudentTestResult(
      currentStudent.id,
      selectedCourseName,
      mod.id,
      scorePercent,
      passed
    );

    // Save attempt in examService
    examService.saveStudentAttempt(verifiedAttempt);

    // Broadcast update across portal
    window.dispatchEvent(new CustomEvent('wegrow_student_mastery_updated'));
    window.dispatchEvent(new CustomEvent('wegrow_attempt_submitted'));

    // Refresh local states
    refreshProgress();

    // Show result view immediately
    setViewResultAttempt({ test, attempt: verifiedAttempt });

    if (passed) {
      showToast(`🎉 Outstanding! You scored ${scorePercent}% and passed "${mod.moduleName}". The next module is now UNLOCKED!`);
    } else {
      showToast(`⚠️ You scored ${scorePercent}%. You need ${passRequired}% to unlock the next module. You can retake this test.`);
    }
  };

  // View past scorecard
  const handleViewScorecard = (mod: CourseModuleDef) => {
    const ctrl = testControls[mod.id];
    const passPercentage = ctrl?.passPercentage || 60;
    const testConfig = buildModuleAssessment(mod, passPercentage);
    const allAttempts = examService.getStudentAttempts(currentStudent.id);
    const modAttempts = allAttempts
      .filter((a) => a.test_id === testConfig.id)
      .sort((a, b) => new Date(b.submitted_at || 0).getTime() - new Date(a.submitted_at || 0).getTime());

    const modMastery = studentMastery[mod.id];
    const scoreVal = modMastery?.score !== undefined ? modMastery.score : 0;
    const hasPassed = Boolean(modMastery?.testPassed || modMastery?.passed || scoreVal >= passPercentage);

    const attempt = modAttempts[0] || {
      id: `attempt-mock-${mod.id}`,
      test_id: testConfig.id,
      student_id: currentStudent.id,
      student_name: currentStudent.name,
      student_email: currentStudent.email,
      score: scoreVal,
      marks_obtained: Math.round((scoreVal * (testConfig.total_marks || 100)) / 100),
      max_score: testConfig.total_marks || 100,
      total_marks: testConfig.total_marks || 100,
      score_percentage: scoreVal,
      status: 'submitted',
      credit_tier: 'gold',
      credit_points_awarded: hasPassed ? 10 : 0,
      is_passed: hasPassed,
      submitted_at: modMastery?.passedAt || new Date().toISOString(),
      answers: {},
    };

    setViewResultAttempt({
      test: testConfig,
      attempt: attempt as StudentAttempt,
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-bold text-slate-500">Loading module tests...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 max-w-md p-4 rounded-2xl bg-slate-900 text-white shadow-2xl border border-slate-700 flex items-start gap-3 animate-in slide-in-from-top-4 duration-200">
          <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs font-semibold leading-relaxed">{toastMessage}</div>
        </div>
      )}

      {/* Top Header Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-950 text-white p-6 sm:p-8 shadow-xl border border-indigo-800/40">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-black tracking-wide uppercase">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Mentor-Driven Sequential Assessment</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-3">
              <span>Module Tests</span>
              <FileCheck className="w-7 h-7 text-indigo-400" />
            </h1>
            <p className="text-xs sm:text-sm text-indigo-200/80 max-w-2xl leading-relaxed">
              When your mentor completes a module and activates its test, it appears live here immediately.
              Pass each module test with &ge; 60% to master the topic and unlock the next module.
            </p>
          </div>

          {/* Enrolled Course & Student Info (Fixed to student enrollment, not selectable) */}
          <div className="shrink-0 bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/15 space-y-2 min-w-[240px]">
            <span className="text-[10px] font-black uppercase text-indigo-200 tracking-wider block">
              Enrolled Course
            </span>
            <div className="w-full bg-slate-900/90 text-white text-xs font-bold px-3 py-2.5 rounded-xl border border-indigo-400/30 flex items-center gap-2 shadow-xs">
              <BookOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">{selectedCourseName || 'Basic Python Course'}</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-indigo-200/70 pt-1">
              <span>Student: {(currentStudent.name || 'Student').split(' ')[0]}</span>
              <span className="font-mono text-indigo-300 font-bold">{currentStudent.batch}</span>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Live Tests Enabled */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Tests Live Now
            </span>
            <div className="flex items-center gap-2 mt-1">
              <span className={`text-2xl font-black ${readyLiveTests.length > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
                {readyLiveTests.length}
              </span>
              {readyLiveTests.length > 0 && (
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Activated by mentor</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        {/* Metric 2: Completed & Passed */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Modules Passed
            </span>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
              {passedCount} / {modules.length}
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Sequential mastery</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Metric 3: Syllabus Progress */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Syllabus Completion
            </span>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {modules.length > 0 ? Math.round((passedCount / modules.length) * 100) : 0}%
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Verified by exam results</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        {/* Metric 4: Pass Benchmark */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Pass Benchmark
            </span>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
              &ge; 60%
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Required to unlock next</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Hero Live Test Banner (if test is currently live and ready to take) */}
      {readyLiveTests.length > 0 ? (
        <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-indigo-500/10 border-2 border-emerald-500/30 dark:border-emerald-500/20 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-black text-[11px] flex items-center gap-1.5 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                  <span>ACTION REQUIRED: TEST IS LIVE</span>
                </span>
                <span className="text-xs text-slate-500 font-medium">Activated by mentor</span>
              </div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {readyLiveTests[0].moduleName} Assessment
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl">
                Your mentor has opened the test for this module. Take the test and score &ge; 60% to immediately unlock the subsequent module!
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleOpenTestInstructions(readyLiveTests[0])}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-lg shadow-emerald-600/25 flex items-center gap-2 shrink-0 transition active:scale-95 cursor-pointer"
            >
              <Zap className="w-4 h-4 text-emerald-200 fill-emerald-200" />
              <span>⚡ Start Module Test Now</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 pt-2 border-t border-emerald-500/20 flex-wrap">
            <span>⏱ Duration: {readyLiveTests[0].suggestedDuration || 25} Mins</span>
            <span>&bull;</span>
            <span>📝 Questions: {readyLiveTests[0].suggestedQuestions || 15} MCQs</span>
            <span>&bull;</span>
            <span>🎯 Passing Score: 60%</span>
            <span>&bull;</span>
            <span>🏆 Unlocks: Module {(readyLiveTests[0].moduleNumber || 1) + 1}</span>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {passedCount === modules.length && modules.length > 0
                ? '🎉 Amazing! You have mastered all modules in this course!'
                : 'No tests are waiting for you right now.'}
            </span>{' '}
            {passedCount < modules.length &&
              'As soon as your mentor activates a test for your next module, it will immediately display right here for you to take.'}
          </div>
        </div>
      )}

      {/* Main Roadmap: All Modules Sequential Status */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              <span>Curriculum Modules & Test Progression</span>
            </h2>
            <p className="text-xs text-slate-500">
              Review test status for each syllabus module in {selectedCourseName}.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshProgress}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Live Status</span>
          </button>
        </div>

        {/* Modules List */}
        <div className="space-y-3.5">
          {modules.map((mod, idx) => {
            const isTestEnabled = !!testControls[mod.id]?.isTestEnabled;
            const isUnlocked = !!syllabusProgressService.isModuleUnlockedForStudent(
              currentStudent.id,
              selectedCourseName,
              idx,
              modules
            )?.isUnlocked;
            const modMastery = studentMastery[mod.id];
            const hasPassed = Boolean(modMastery?.passed || modMastery?.testPassed);
            const score = modMastery?.score;
            const nextMod = modules[idx + 1];

            return (
              <div
                key={mod.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all duration-150 ${
                  hasPassed
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                    : isTestEnabled && isUnlocked
                    ? 'bg-gradient-to-r from-emerald-50/70 to-indigo-50/40 dark:from-emerald-950/30 dark:to-indigo-950/20 border-emerald-400 dark:border-emerald-700 shadow-sm'
                    : isUnlocked
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800/60 opacity-80'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Module Info */}
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-9 h-9 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                        hasPassed
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : isTestEnabled && isUnlocked
                          ? 'bg-gradient-to-br from-emerald-600 to-indigo-600 text-white shadow-md'
                          : isUnlocked
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {hasPassed ? <Check className="w-4 h-4" /> : isUnlocked ? mod.moduleNumber || idx + 1 : <Lock className="w-4 h-4" />}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">
                          {mod.moduleName}
                        </h3>

                        {mod.topic && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {mod.topic}
                          </span>
                        )}

                        {/* Status Badges */}
                        {hasPassed ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>PASSED ({score}%)</span>
                          </span>
                        ) : score !== undefined ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-700 flex items-center gap-1">
                            <XCircle className="w-3 h-3 text-rose-600" />
                            <span>FAILED ({score}%) &bull; RETAKE REQUIRED</span>
                          </span>
                        ) : isTestEnabled && isUnlocked ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-white flex items-center gap-1 shadow-xs animate-pulse">
                            <Zap className="w-3 h-3 fill-white" />
                            <span>TEST LIVE NOW</span>
                          </span>
                        ) : !isUnlocked ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>Locked &bull; Pass Module {idx} first</span>
                          </span>
                        ) : isUnlocked ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Waiting for Mentor</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {mod.description}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1 flex-wrap">
                        <span>Duration: {mod.suggestedDuration || 25} mins &bull; {mod.suggestedQuestions || 15} questions</span>
                        {!isUnlocked ? (
                          <>
                            <span>&bull;</span>
                            <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              <span>Pass Module {idx} test (≥ 60%) first to unlock</span>
                            </span>
                          </>
                        ) : nextMod && (
                          <>
                            <span>&bull;</span>
                            <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
                              <Unlock className="w-3 h-3" />
                              Pass &ge; 60% unlocks Module {nextMod.moduleNumber || idx + 2}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                    {hasPassed ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleViewScorecard(mod)}
                          className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-slate-500" />
                          <span>View Scorecard</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenTestInstructions(mod)}
                          className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <span>Practice Retake</span>
                        </button>
                      </div>
                    ) : isTestEnabled && isUnlocked ? (
                      <div className="flex items-center gap-2">
                        {score !== undefined && (
                          <button
                            type="button"
                            onClick={() => handleViewScorecard(mod)}
                            className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-500" />
                            <span>View Scorecard</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenTestInstructions(mod)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md shadow-emerald-600/25 flex items-center gap-2 transition active:scale-95 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>{score !== undefined ? 'Retake Module Test' : 'Take Module Test'}</span>
                        </button>
                      </div>
                    ) : isUnlocked ? (
                      <div className="flex items-center gap-2">
                        {score !== undefined && (
                          <button
                            type="button"
                            onClick={() => handleViewScorecard(mod)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-500" />
                            <span>View Scorecard</span>
                          </button>
                        )}
                        <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-semibold">
                          Awaiting mentor to enable
                        </span>
                      </div>
                    ) : (
                      <span className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-400 text-xs font-semibold flex items-center gap-1.5 border border-slate-200 dark:border-slate-700">
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Pass Module {idx} first (≥ 60%)</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pre-Exam Instructions Modal */}
      {selectedTestForInstructions && (
        <PreExamInstructionsModal
          test={selectedTestForInstructions}
          onClose={() => {
            setSelectedTestForInstructions(null);
            setActiveModExam(null);
          }}
          onStartExam={handleLaunchExam}
        />
      )}

      {/* Fullscreen Examination Interface */}
      {activeModExam && !selectedTestForInstructions && (
        <StudentExamInterface
          test={activeModExam.test}
          student={currentStudent}
          onExamSubmitted={handleExamSubmitted}
          onExit={() => setActiveModExam(null)}
        />
      )}

      {/* Scorecard & Answer Review Modal */}
      {viewResultAttempt && (
        <ExamResultsViewModal
          test={viewResultAttempt.test}
          attempt={viewResultAttempt.attempt}
          onClose={() => setViewResultAttempt(null)}
          onRetake={() => {
            const currentTestId = viewResultAttempt.test.id;
            const mod =
              modules.find((m) => `mod-assessment-${m.id}` === currentTestId) ||
              modules.find((m) => m.moduleName.toLowerCase().includes(viewResultAttempt.test.title.toLowerCase())) ||
              modules[0];
            setViewResultAttempt(null);
            if (mod) {
              handleOpenTestInstructions(mod);
            }
          }}
          onReviewSyllabus={() => {
            setViewResultAttempt(null);
            navigate('/student/syllabus');
          }}
        />
      )}
    </div>
  );
};
