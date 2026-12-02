import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import mammoth from 'mammoth';
import api from '../api/client';
import { syllabusProgressService, CourseModuleDef } from '../modules/examination/services/syllabusProgressService';
import {
  BookOpen,
  Plus,
  Clock,
  IndianRupee,
  FileText,
  Search,
  Sparkles,
  X,
  Download,
  Layers,
  CheckCircle,
  ExternalLink,
  Award,
  ChevronRight,
  ShieldCheck,
  Upload,
} from 'lucide-react';

export const CoursesPage: React.FC = () => {
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSyllabusCourse, setSelectedSyllabusCourse] = useState<any | null>(null);
  const [docxHtml, setDocxHtml] = useState<string | null>(null);
  const [docxLoading, setDocxLoading] = useState(false);
  const [docxError, setDocxError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedSyllabusCourse) {
      setDocxHtml(null);
      setDocxError(null);
      setDocxLoading(false);
      return;
    }

    const fileName =
      selectedSyllabusCourse.syllabus_file ||
      syllabusProgressService.getCourseSyllabusFile(selectedSyllabusCourse.course_name);

    if (!fileName || !fileName.toLowerCase().endsWith('.docx')) {
      setDocxHtml(null);
      setDocxError(null);
      setDocxLoading(false);
      return;
    }

    let cancelled = false;
    const loadDocx = async () => {
      setDocxLoading(true);
      setDocxError(null);
      setDocxHtml(null);
      try {
        const res = await fetch(`/syllabus/${encodeURIComponent(fileName)}`);
        if (!res.ok) {
          throw new Error(`Could not load ${fileName} (${res.status})`);
        }
        const arrayBuffer = await res.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (!cancelled) {
          const parser = new DOMParser();
          const doc = parser.parseFromString(result.value, 'text/html');

          // Style the main title / first heading (e.g. "HTML Course Syllabus") centered & highlighted
          const firstBlock = doc.body.firstElementChild as HTMLElement | null;
          if (firstBlock) {
            const firstText = (firstBlock.textContent || '').trim();
            if (firstText.length > 0 && firstText.length <= 120) {
              firstBlock.className =
                'text-center text-xl sm:text-2xl font-black text-indigo-950 bg-gradient-to-r from-indigo-50 via-purple-50 to-indigo-50 border border-indigo-200 rounded-2xl py-3.5 px-5 mb-6 shadow-xs';
            }
          }

          // Enhance headings and standalone bold paragraphs so sections stand out clearly
          const allElements = Array.from(doc.body.querySelectorAll('h1, h2, h3, p'));
          allElements.forEach((el, idx) => {
            if (idx === 0 && el === firstBlock) return;
            const text = (el.textContent || '').trim();
            if (!text) return;

            const tag = el.tagName.toLowerCase();
            const isCourseSyllabusTitle = /course\s+syllabus|syllabus$/i.test(text) && text.length <= 100;
            const isSectionKeyword = /^(module|unit|week|day|phase|section|chapter|topic|part)\s*\d*/i.test(text);
            const isOnlyStrong =
              tag === 'p' &&
              el.children.length === 1 &&
              (el.children[0].tagName.toLowerCase() === 'strong' || el.children[0].tagName.toLowerCase() === 'b') &&
              text.length <= 100;

            if (tag === 'h1' || isCourseSyllabusTitle) {
              el.className =
                'text-center text-xl sm:text-2xl font-black text-indigo-950 bg-gradient-to-r from-indigo-50 via-purple-50 to-indigo-50 border border-indigo-200 rounded-2xl py-3 px-5 my-6 shadow-xs';
            } else if (tag === 'h2' || isSectionKeyword || isOnlyStrong) {
              el.className =
                'text-sm sm:text-base font-extrabold text-indigo-900 bg-indigo-50/70 border-l-4 border-indigo-600 px-3 py-1.5 rounded-r-lg mt-5 mb-2.5';
            } else if (tag === 'h3') {
              el.className = 'text-sm font-bold text-slate-900 mt-4 mb-1.5';
            }
          });

          setDocxHtml(doc.body.innerHTML);
        }
      } catch (err: any) {
        if (!cancelled) {
          setDocxError(err?.message || 'Failed to render Word document.');
        }
      } finally {
        if (!cancelled) {
          setDocxLoading(false);
        }
      }
    };

    loadDocx();
    return () => {
      cancelled = true;
    };
  }, [selectedSyllabusCourse]);

  // Future Syllabus Additions: Attach document file
  const [showAttachSyllabusModal, setShowAttachSyllabusModal] = useState(false);
  const [syllabusInputFileName, setSyllabusInputFileName] = useState('');

  // Future Syllabus Additions: Add new module
  const [showAddModuleModal, setShowAddModuleModal] = useState(false);
  const [newModNumber, setNewModNumber] = useState(1);
  const [newModName, setNewModName] = useState('');
  const [newModTopic, setNewModTopic] = useState('HTML');
  const [newModDesc, setNewModDesc] = useState('');
  const [newModActivity, setNewModActivity] = useState('');

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // New Course Form
  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [durationDays, setDurationDays] = useState(60);
  const [fees, setFees] = useState(15000);
  const [syllabus, setSyllabus] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchCourses = async () => {
    try {
      setLoading(true);
      const res = await api.get('/courses');
      setCourses(res.data || []);
    } catch (err) {
      console.error('Failed to load courses', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post('/courses', {
        course_name: courseName,
        course_code: courseCode,
        duration_days: durationDays,
        fees,
        syllabus,
      });
      setShowAddModal(false);
      setCourseName('');
      setCourseCode('');
      setSyllabus('');
      fetchCourses();
    } catch (err) {
      console.error('Failed to create course', err);
    } finally {
      setSaving(false);
    }
  };

  const filtered = courses.filter((c) => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return true;
    const termNoUnderscore = term.replace(/_/g, ' ');
    const name = (c.course_name || '').toLowerCase();
    const nameNoUnderscore = name.replace(/_/g, ' ');
    const code = (c.course_code || '').toLowerCase();
    const file = (c.syllabus_file || '').toLowerCase();
    return (
      name.includes(term) ||
      nameNoUnderscore.includes(termNoUnderscore) ||
      code.includes(term) ||
      file.includes(term)
    );
  });

  const handleDownloadSyllabus = (course: any) => {
    const file = course.syllabus_file || syllabusProgressService.getCourseSyllabusFile(course.course_name);
    if (file) {
      const link = document.createElement('a');
      link.href = `/syllabus/${encodeURIComponent(file)}`;
      link.download = file;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      alert(`Official document for "${course.course_name}" is currently being updated.`);
    }
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span>Courses Catalog</span>
            <Sparkles className="w-5 h-5 text-indigo-500" />
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage curriculum, fees, syllabus and duration
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search courses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition"
            />
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Course</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48 text-slate-400">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((course) => {
            const modulesCount = course.modules?.length || 4;
            return (
              <div
                key={course._id || course.course_name}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700/60 rounded-3xl p-5 sm:p-6 flex flex-col justify-between shadow-2xs hover:shadow-lg transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold uppercase tracking-wider">
                      {course.course_code || 'COURSE'}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 font-semibold">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {course.duration_days ? `${course.duration_days} Days` : '90 Days'}
                    </span>
                  </div>

                  <h3 className="text-base font-black text-slate-900 dark:text-white mb-2 line-clamp-1">
                    {course.course_name}
                  </h3>

                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-4 leading-relaxed">
                    {course.syllabus || 'Comprehensive industry-aligned curriculum and hands-on assignments.'}
                  </p>

                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 mb-4 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Curriculum</span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mt-0.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{modulesCount} Detailed Modules</span>
                      </span>
                    </div>

                    {course.syllabus_file ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadSyllabus(course);
                        }}
                        className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs hover:scale-102 active:scale-98"
                        title={`Download official syllabus: ${course.syllabus_file}`}
                      >
                        <FileText className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Download .docx</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        Digital Syllabus
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                      ₹{Number(course.fees || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                      Active
                    </span>
                  </div>

                  {/* View Syllabus CTA Button */}
                  <button
                    onClick={() => setSelectedSyllabusCourse(course)}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-50 to-purple-50 hover:from-indigo-100 hover:to-purple-100 dark:from-indigo-950/40 dark:to-purple-950/40 dark:hover:from-indigo-900/60 dark:hover:to-purple-900/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-98 shadow-2xs"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>View Syllabus</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Course Syllabus Modal - Clean Syllabus Only View */}
      {selectedSyllabusCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-3xl p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto touch-scroll space-y-6">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {selectedSyllabusCourse.course_code || 'SYLLABUS'}
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {selectedSyllabusCourse.course_name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 mb-4 leading-relaxed">
                  {selectedSyllabusCourse.syllabus || 'Comprehensive industry-aligned curriculum and hands-on assignments.'}
                </p>
              </div>

              <button
                onClick={() => setSelectedSyllabusCourse(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official Document Syllabus Banner */}
            <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    Official Document Syllabus
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {selectedSyllabusCourse.syllabus_file || syllabusProgressService.getCourseSyllabusFile(selectedSyllabusCourse.course_name)
                      ? `File attached: ${selectedSyllabusCourse.syllabus_file || syllabusProgressService.getCourseSyllabusFile(selectedSyllabusCourse.course_name)}`
                      : 'Digital syllabus catalog active'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {(selectedSyllabusCourse.syllabus_file || syllabusProgressService.getCourseSyllabusFile(selectedSyllabusCourse.course_name)) && (
                  <button
                    onClick={() => handleDownloadSyllabus(selectedSyllabusCourse)}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition cursor-pointer active:scale-98"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Syllabus (.docx)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSyllabusInputFileName(selectedSyllabusCourse.syllabus_file || '');
                    setShowAttachSyllabusModal(true);
                  }}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center gap-1.5 hover:bg-indigo-50 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Attach or update syllabus document file"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Attach / Update File</span>
                </button>
              </div>
            </div>

            {/* Word Document (.docx) Viewer */}
            {docxLoading && (
              <div className="p-10 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-center space-y-2">
                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Loading Word document syllabus...
                </p>
              </div>
            )}

            {docxError && !docxLoading && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                Could not preview Word document ({docxError}). Showing structured syllabus below.
              </div>
            )}

            {docxHtml && !docxLoading ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 p-6 sm:p-10 shadow-inner overflow-x-auto">
                <div
                  className="prose prose-sm max-w-none
                    [&_h1]:text-xl [&_h1]:font-black [&_h1]:text-slate-900 [&_h1]:mb-3 [&_h1]:mt-4
                    [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-indigo-900 [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:border-b [&_h2]:border-slate-200 [&_h2]:pb-1
                    [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-800 [&_h3]:mb-1.5 [&_h3]:mt-4
                    [&_p]:text-sm [&_p]:text-slate-700 [&_p]:leading-relaxed [&_p]:mb-2
                    [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ul]:space-y-1 [&_ul]:text-sm [&_ul]:text-slate-700
                    [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_ol]:space-y-1 [&_ol]:text-sm [&_ol]:text-slate-700
                    [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_table]:text-xs
                    [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-bold [&_th]:text-slate-800
                    [&_td]:border [&_td]:border-slate-300 [&_td]:px-3 [&_td]:py-2 [&_td]:text-slate-700"
                  dangerouslySetInnerHTML={{ __html: docxHtml }}
                />
              </div>
            ) : !docxLoading && (
              <>
                {/* Course Overview / Summary */}
                {selectedSyllabusCourse.syllabus && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                    <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-1.5">
                      Course Overview
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {selectedSyllabusCourse.syllabus}
                    </p>
                  </div>
                )}

                {/* Modules Breakdown - Pure Syllabus View */}
                <div className="space-y-3">
              <div className="pb-1">
                <h4 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 tracking-wider">
                  Syllabus Modules ({(selectedSyllabusCourse.modules || []).length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Detailed topics, curriculum structure, and practical activities for {selectedSyllabusCourse.course_name}.
                </p>
              </div>

              {(selectedSyllabusCourse.modules || []).map((mod: any, mIdx: number) => (
                <div
                  key={mod.id || mIdx}
                  className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 transition space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                        {mod.moduleNumber || mIdx + 1}
                      </span>
                      <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                        {mod.moduleName}
                      </h5>
                    </div>

                    {mod.topic && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        {mod.topic}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-8">
                    {mod.description}
                  </p>

                  {mod.practicalActivity && (
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300 italic pl-8 flex items-center gap-1">
                      <span>🛠️ Practical Activity:</span>
                      <span>{mod.practicalActivity}</span>
                    </p>
                  )}

                  {mod.subtopics && mod.subtopics.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 pl-8">
                      {mod.subtopics.map((st: string, sIdx: number) => (
                        <span
                          key={sIdx}
                          className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        >
                          {st}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
              </>
            )}

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedSyllabusCourse(null)}
                className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Course Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto touch-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">Add New Course</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Course Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Full Stack Web Development"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Course Code</label>
                  <input
                    type="text"
                    placeholder="FSWD-01"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Standard Fees (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={fees}
                  onChange={(e) => setFees(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Syllabus Overview</label>
                <textarea
                  rows={3}
                  placeholder="Outline key topics and tools taught..."
                  value={syllabus}
                  onChange={(e) => setSyllabus(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-bold bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl shadow-md hover:from-indigo-500 hover:to-violet-500 transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Attach / Update Syllabus File Modal (Future Syllabus Addition) */}
      {showAttachSyllabusModal && selectedSyllabusCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Attach Syllabus Document
                </h3>
              </div>
              <button
                onClick={() => setShowAttachSyllabusModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              Attach or update the official syllabus file (.pdf or .docx) for <span className="font-bold text-slate-800 dark:text-slate-200">{selectedSyllabusCourse.course_name}</span>.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!syllabusInputFileName.trim()) return;
                const fileName = syllabusInputFileName.trim();
                syllabusProgressService.saveCourseSyllabusFile(
                  selectedSyllabusCourse.course_name,
                  fileName
                );
                setSelectedSyllabusCourse((prev: any) =>
                  prev ? { ...prev, syllabus_file: fileName } : null
                );
                setCourses((prevCourses) =>
                  prevCourses.map((c) =>
                    c.course_name.toLowerCase() === selectedSyllabusCourse.course_name.toLowerCase()
                      ? { ...c, syllabus_file: fileName }
                      : c
                  )
                );
                showToast(`✅ Attached syllabus "${fileName}" successfully!`);
                setShowAttachSyllabusModal(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Choose File from Computer
                </label>
                <input
                  type="file"
                  accept=".docx,.pdf,.doc"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setSyllabusInputFileName(file.name);
                    }
                  }}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Syllabus Document File Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Basic Python Course.docx"
                  value={syllabusInputFileName}
                  onChange={(e) => setSyllabusInputFileName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1.5">
                  Or select from uploaded syllabus library:
                </label>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {[
                    'Basic Python Course.docx',
                    'Advanced Python Course.docx',
                    'Basic_java_course.docx',
                    'Advanced_Java_Syllabus.docx',
                    'Full_Stack_AI_Python_Course_syllabus.docx',
                    'Fullstack_AI_Java.docx',
                    '1783595095_HTML_Course_Syllabus.pdf',
                    '1781774690_Basic_Python_Course_Syllabus.docx',
                    '1781850679__MERN__Full_Stack_Development_Syllabus.docx',
                    '1786009045_Data_Science_Syllabus.docx',
                    '1785497529_Video_Creation_Course_Syllabus.docx',
                    '1783595120_Java_Full_Stack_Syllabus.pdf',
                  ].map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => setSyllabusInputFileName(fn)}
                      className="w-full text-left text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-300 font-mono truncate transition flex items-center justify-between"
                    >
                      <span className="truncate">{fn}</span>
                      {syllabusInputFileName === fn && (
                        <CheckCircle className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-1" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAttachSyllabusModal(false)}
                  className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs transition cursor-pointer"
                >
                  Save Syllabus File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Module Modal (Future Curriculum Expansion) */}
      {showAddModuleModal && selectedSyllabusCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Add New Module to Syllabus
                </h3>
              </div>
              <button
                onClick={() => setShowAddModuleModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              Adding module to <span className="font-bold text-slate-800 dark:text-slate-200">{selectedSyllabusCourse.course_name}</span>. This module will immediately become eligible for test conduction and question generation.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newModName.trim()) return;

                const newMod: CourseModuleDef = {
                  id: `custom-mod-${Date.now()}`,
                  moduleNumber: Number(newModNumber) || (selectedSyllabusCourse.modules?.length || 0) + 1,
                  moduleName: newModName.trim(),
                  topic: newModTopic.trim() || 'General',
                  description: newModDesc.trim() || 'Topics and core concepts covered in this module.',
                  practicalActivity: newModActivity.trim() || undefined,
                  subtopics: newModDesc
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  durationDays: 1,
                  suggestedDuration: 25,
                  suggestedQuestions: 15,
                };

                syllabusProgressService.saveCustomModule(
                  selectedSyllabusCourse.course_name,
                  newMod
                );

                const updatedModules = syllabusProgressService.getModulesForCourse(
                  selectedSyllabusCourse.course_name
                );

                setSelectedSyllabusCourse((prev: any) =>
                  prev ? { ...prev, modules: updatedModules } : null
                );

                showToast(`✅ Added Module ${newMod.moduleNumber}: "${newMod.moduleName}" to syllabus!`);
                setShowAddModuleModal(false);
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Module # *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newModNumber}
                    onChange={(e) => setNewModNumber(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 font-bold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Question Bank Topic *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HTML, CSS, JavaScript, Python"
                    value={newModTopic}
                    onChange={(e) => setNewModTopic(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Module Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Module 11: Web Components & Custom Elements"
                  value={newModName}
                  onChange={(e) => setNewModName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Topics Covered (comma separated or description)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Custom elements, Shadow DOM, HTML templates, lifecycle callbacks"
                  value={newModDesc}
                  onChange={(e) => setNewModDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Practical Activity
                </label>
                <input
                  type="text"
                  placeholder="e.g. Create a reusable custom navigation bar with Shadow DOM."
                  value={newModActivity}
                  onChange={(e) => setNewModActivity(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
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

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-3 text-xs font-bold">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
