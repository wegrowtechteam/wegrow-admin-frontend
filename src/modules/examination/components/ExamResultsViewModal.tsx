import React, { useState } from 'react';
import { AssessmentConfig, StudentAttempt } from '../types';
import { useAuth } from '../../../context/AuthContext';
import { examService } from '../services/examService';
import {
  CheckCircle2,
  XCircle,
  ShieldAlert,
  X,
  FileText,
  Key,
  Lock,
} from 'lucide-react';

interface ExamResultsViewModalProps {
  test: AssessmentConfig;
  attempt: StudentAttempt;
  onClose: () => void;
  onRetake?: () => void;
  onReviewSyllabus?: () => void;
}

export const ExamResultsViewModal: React.FC<ExamResultsViewModalProps> = ({
  test,
  attempt,
  onClose,
  onRetake,
  onReviewSyllabus,
}) => {
  const { user } = useAuth();
  const isStudent = user?.role === 'student' || (user as any)?.user_type === 'student';
  const isAdminOrMentor = !isStudent;

  const [currentTest, setCurrentTest] = useState<AssessmentConfig>(() => {
    return examService.getAssessmentById(test.id) || test;
  });

  const isHiddenAnswersMode = currentTest.result_visibility === 'scheduled';
  const isAnswerKeyReleased = Boolean(currentTest.is_answer_key_released);

  // Exact rule requested by user:
  // "it will shows the score of the test either pass or fail with mark don't show the answer until they pass the exam"
  // - Mentors and admins can view answers for grading/auditing.
  // - Students can ONLY see answers if they PASSED the exam (hasPassed === true).
  // - If the student FAILED (hasPassed === false), answers remain strictly hidden/locked until they pass.
  // - Also respects hidden answers mode (scheduled release) if configured.
  const passThreshold =
    currentTest.passing_percentage ||
    (currentTest as any).pass_percentage ||
    test.passing_percentage ||
    (test as any).pass_percentage ||
    60;

  const hasPassed = Boolean(
    attempt.is_passed ||
    (attempt.score_percentage !== undefined && attempt.score_percentage >= passThreshold)
  );

  const isModuleTest = Boolean(currentTest.id?.startsWith('mod-assessment-') || test.id?.startsWith('mod-assessment-'));
  const canViewAnswers =
    isAdminOrMentor ||
    (isModuleTest
      ? hasPassed && (!isHiddenAnswersMode || isAnswerKeyReleased)
      : !isHiddenAnswersMode || isAnswerKeyReleased);
  const questions = currentTest.questions || test.questions || [];

  const totalMarks =
    attempt.total_marks ||
    currentTest.total_marks ||
    test.total_marks ||
    (questions.length ? questions.reduce((sum, q) => sum + (q.marks || 5), 0) : 40);

  const marksObtained =
    attempt.marks_obtained !== undefined
      ? attempt.marks_obtained
      : attempt.score !== undefined
      ? attempt.score
      : Math.round(((attempt.score_percentage || 0) * totalMarks) / 100);

  const handleToggleRelease = () => {
    const updated = examService.toggleAnswerKeyRelease(
      currentTest.id,
      !currentTest.is_answer_key_released,
      user?.name || 'Admin / Mentor'
    );
    if (updated) {
      setCurrentTest(updated);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-transparent">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                hasPassed
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {hasPassed ? <CheckCircle2 className="w-6 h-6" /> : <XCircle className="w-6 h-6" />}
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">Examination Scorecard</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{test.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-700 dark:text-slate-300">
          {/* Main Score Banner */}
          <div
            className={`p-6 rounded-3xl ${
              hasPassed
                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800'
            } border flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left`}
          >
            <div>
              <div className="flex items-center justify-center sm:justify-start gap-2 mb-2 flex-wrap">
                <span
                  className={`text-xs font-black uppercase px-3 py-1 rounded-full flex items-center gap-1.5 ${
                    attempt.status === 'disqualified'
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-600'
                      : hasPassed
                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-600 shadow-xs'
                      : 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-600 shadow-xs'
                  }`}
                >
                  {attempt.status === 'disqualified' ? (
                    <>
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Disqualified (Tab Violation)</span>
                    </>
                  ) : hasPassed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Examination Passed</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                      <span>Examination Failed</span>
                    </>
                  )}
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Passing Threshold: {passThreshold}%
                </span>
              </div>

              <div
                className={`text-5xl font-black tracking-tight ${
                  hasPassed
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {attempt.score_percentage}%
                <span className="text-lg font-bold text-slate-500 dark:text-slate-400 ml-2">Total Score</span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold mt-2 flex items-center gap-1.5 justify-center sm:justify-start">
                <span>Marks Obtained:</span>
                <strong className="text-slate-900 dark:text-white font-black text-sm">
                  {marksObtained}
                </strong>
                <span>/ {totalMarks} Total Marks</span>
              </p>
            </div>

            {/* Performance Status Summary */}
            <div
              className={`p-4 rounded-2xl ${
                hasPassed
                  ? 'bg-emerald-100/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60'
                  : 'bg-rose-100/70 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/60'
              } border max-w-sm text-xs font-semibold leading-relaxed text-center sm:text-left`}
            >
              {hasPassed ? (
                <div className="text-emerald-900 dark:text-emerald-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 justify-center sm:justify-start">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Module Test Passed!</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-normal">
                    You have mastered this module. The next module test in your curriculum is now unlocked.
                  </p>
                </div>
              ) : (
                <div className="text-rose-900 dark:text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 justify-center sm:justify-start">
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>Retake Required</span>
                  </div>
                  <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-normal">
                    Score is below the {passThreshold}% passing benchmark. Review your syllabus materials and retake this test to proceed.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Answer Review Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-500" />
                <span>Question-by-Question Analysis & Review</span>
              </h4>
              <div className="flex items-center gap-2">
                {isAdminOrMentor && isHiddenAnswersMode && (
                  <button
                    type="button"
                    onClick={handleToggleRelease}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs ${
                      currentTest.is_answer_key_released
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-600 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200'
                        : 'bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-600 text-amber-800 dark:text-amber-300 hover:bg-amber-200'
                    }`}
                    title="Control whether examinees can see solutions"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>
                      {currentTest.is_answer_key_released
                        ? '✓ Key Released (Click to Lock)'
                        : 'Release Key to Students'}
                    </span>
                  </button>
                )}
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full border flex items-center gap-1 ${
                    canViewAnswers
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {canViewAnswers ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Solutions Available</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-500" />
                      <span>Answers Locked Until Passed</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            {!canViewAnswers ? (
              <div className="p-8 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-300 dark:border-amber-700/60">
                  <Lock className="w-6 h-6" />
                </div>
                <h5 className="text-base font-bold text-slate-900 dark:text-white">
                  Answers & Solutions are Locked
                </h5>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  To ensure academic integrity and encourage revision, correct answers and detailed solution walkthroughs are strictly sealed until you achieve a passing score of at least {passThreshold}%.
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[11px] font-bold border border-amber-300 dark:border-amber-700">
                  <Lock className="w-3 h-3" />
                  <span>Pass the test (≥ {passThreshold}%) to unlock official solutions</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {questions.map((q, idx) => {
                  const studentAns = attempt.answers?.[q.id];
                  return (
                    <div
                      key={q.id}
                      className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          Question {idx + 1} &bull; {q.topic || 'General'}
                        </span>
                        <span className="text-xs font-bold text-slate-500">{q.marks} Marks</span>
                      </div>

                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {q.question_text?.replace(/\s*\([Vv]ariation\s*\d+\)/gi, '')}
                      </p>

                      {q.code_snippet && (
                        <pre className="p-3 rounded-xl bg-slate-900 text-emerald-400 font-mono text-xs overflow-x-auto">
                          {q.code_snippet}
                        </pre>
                      )}

                      {/* Display Choices if MCQ / True False */}
                      {q.options && (
                        <div className="space-y-1.5 pt-1">
                          {q.options.map((opt, optIdx) => {
                            const isSelected =
                              studentAns === optIdx || (Array.isArray(studentAns) && studentAns.includes(optIdx));
                            const isCorrectOpt =
                              q.correct_answer === optIdx ||
                              (Array.isArray(q.correct_answer) && q.correct_answer.includes(optIdx));

                            return (
                              <div
                                key={optIdx}
                                className={`p-2.5 rounded-xl text-xs flex items-center justify-between border ${
                                  isCorrectOpt
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-600 text-emerald-900 dark:text-emerald-300 font-bold'
                                    : isSelected
                                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-600 text-rose-900 dark:text-rose-300 font-semibold'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                <span>
                                  {String.fromCharCode(65 + optIdx)}. {opt}
                                </span>
                                {isCorrectOpt && (
                                  <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                                    ✓ Correct Answer
                                  </span>
                                )}
                                {isSelected && !isCorrectOpt && (
                                  <span className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400">
                                    ✗ Your Selection
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Text Answers */}
                      {!q.options && (
                        <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                          <div>
                            <span className="text-slate-400">Your Answer: </span>
                            <strong className="text-slate-900 dark:text-white font-mono">{String(studentAns ?? 'None')}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400">Correct Answer: </span>
                            <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                              {String(q.correct_answer)}
                            </strong>
                          </div>
                        </div>
                      )}

                      {/* Solution / Mentor Explanation */}
                      {q.explanation && (
                        <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 text-xs text-indigo-950 dark:text-indigo-200">
                          <strong className="block font-bold text-indigo-700 dark:text-indigo-300 mb-0.5">
                            Solution Explanation:
                          </strong>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs font-semibold">
            {!hasPassed ? (
              <span className="text-rose-600 dark:text-rose-400">
                Score below {passThreshold}%. Retake the module test to unlock answers and the next module.
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">
                ✓ Module test passed! Next module is unlocked in your syllabus.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {isModuleTest && !hasPassed && onRetake && (
              <button
                onClick={onRetake}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition cursor-pointer"
              >
                Retake Assessment
              </button>
            )}
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition cursor-pointer"
            >
              Close & Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
