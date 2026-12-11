import React, { useState } from 'react';
import { Upload, FileText, Sparkles, Download, ArrowRight, Check, Loader2, AlertCircle } from 'lucide-react';
import { GameMode } from '../types';
import { apiService, getErrorMessage } from '../services/apiService';

interface ResumeBuilderProps {
    setMode: (mode: GameMode) => void;
}

interface ResumeData {
    name: string;
    email: string;
    phone: string;
    location: string;
    summary: string;
    experience: Array<{
        company: string;
        title: string;
        duration: string;
        description: string[];
    }>;
    education: Array<{
        school: string;
        degree: string;
        year: string;
    }>;
    skills: string[];
    projects: Array<{
        name: string;
        description: string;
        technologies: string[];
    }>;
}

const asText = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** AI output is not guaranteed to match the schema; coerce it so rendering never crashes. */
const normalizeResume = (raw: unknown): ResumeData => {
    const data = asRecord(raw);
    return {
        name: asText(data.name),
        email: asText(data.email),
        phone: asText(data.phone),
        location: asText(data.location),
        summary: asText(data.summary),
        experience: asList(data.experience).map((item) => {
            const entry = asRecord(item);
            const description = entry.description;
            return {
                company: asText(entry.company),
                title: asText(entry.title),
                duration: asText(entry.duration),
                description: Array.isArray(description) ? description.map(asText) : description ? [asText(description)] : [],
            };
        }),
        education: asList(data.education).map((item) => {
            const entry = asRecord(item);
            return { school: asText(entry.school), degree: asText(entry.degree), year: asText(entry.year) };
        }),
        skills: asList(data.skills).map(asText).filter(Boolean),
        projects: asList(data.projects).map((item) => {
            const entry = asRecord(item);
            return {
                name: asText(entry.name),
                description: asText(entry.description),
                technologies: asList(entry.technologies).map(asText).filter(Boolean),
            };
        }),
    };
};

export const ResumeBuilder: React.FC<ResumeBuilderProps> = ({ setMode }) => {
    const [step, setStep] = useState<'choice' | 'upload' | 'form' | 'preview'>('choice');
    const [isUploading, setIsUploading] = useState(false);
    const [isEnhancing, setIsEnhancing] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [enhanceError, setEnhanceError] = useState<string | null>(null);
    const [resumeData, setResumeData] = useState<ResumeData | null>(null);

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        setIsUploading(true);
        setUploadError(null);

        try {
            const parsed = await apiService.parseResume(file);
            setResumeData(normalizeResume(parsed));
            setStep('preview');
        } catch (error) {
            setUploadError(getErrorMessage(error, 'Could not read this resume. Please try again.'));
        } finally {
            setIsUploading(false);
        }
    };

    const handleEnhance = async () => {
        if (!resumeData) return;

        setIsEnhancing(true);
        setEnhanceError(null);

        try {
            const enhanced = await apiService.enhanceResume(resumeData);
            setResumeData(normalizeResume(enhanced));
        } catch (error) {
            setEnhanceError(getErrorMessage(error, 'Could not enhance the resume. Please try again.'));
        } finally {
            setIsEnhancing(false);
        }
    };

    const handleManualEntry = () => {
        setResumeData({
            name: '',
            email: '',
            phone: '',
            location: '',
            summary: '',
            experience: [],
            education: [],
            skills: [],
            projects: [],
        });
        setStep('form');
    };

    // Choice Screen
    if (step === 'choice') {
        return (
            <div className="h-full w-full flex flex-col bg-slate-950 text-white overflow-y-auto">
                {/* Header */}
                <div className="p-6 border-b border-slate-800">
                    <h1 className="text-2xl md:text-3xl font-bold text-white">
                        Resume Builder
                    </h1>
                    <p className="text-gray-500 text-sm mt-1">Create a professional resume powered by AI</p>
                </div>

                {/* Choice Cards */}
                <div className="flex-1 flex items-center justify-center p-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl w-full">
                        {/* Upload Option */}
                        <div className="bg-gradient-to-br from-slate-900 to-slate-900 rounded-2xl border border-purple-500/20 p-8 relative overflow-hidden group hover:border-purple-500/40 transition-all cursor-pointer"
                            onClick={() => setStep('upload')}>
                            

                            <div className="relative z-10">
                                <div className="w-16 h-16 bg-purple-500/20 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                                    <Upload size={32} className="text-purple-400" />
                                </div>

                                <h2 className="text-2xl font-bold mb-2">Upload Existing Resume</h2>
                                <p className="text-gray-400 mb-6">
                                    Upload your current resume (PDF, PNG, JPG) and let AI extract and enhance the information
                                </p>

                                <div className="flex items-center gap-2 text-purple-400 font-bold">
                                    <span>Get Started</span>
                                    <ArrowRight size={18} className="group-hover:translate-x-2 transition-transform" />
                                </div>
                            </div>
                        </div>

                        {/* Manual Entry Option */}
                        <div className="bg-gradient-to-br from-slate-900 to-slate-900 rounded-2xl border border-blue-500/20 p-8 relative overflow-hidden group hover:border-blue-500/40 transition-all cursor-pointer"
                            onClick={handleManualEntry}>
                            

                            <div className="relative z-10">
                                <div className="w-16 h-16 bg-blue-500/20 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                                    <FileText size={32} className="text-blue-400" />
                                </div>

                                <h2 className="text-2xl font-bold mb-2">Create from Scratch</h2>
                                <p className="text-gray-400 mb-6">
                                    Start with a blank canvas and fill in your details manually with AI assistance
                                </p>

                                <div className="flex items-center gap-2 text-blue-400 font-bold">
                                    <span>Get Started</span>
                                    <ArrowRight size={18} className="group-hover:translate-x-2 transition-transform" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // Upload Screen
    if (step === 'upload') {
        return (
            <div className="h-full w-full flex flex-col bg-slate-950 text-white overflow-y-auto">
                <div className="p-6 border-b border-slate-800">
                    <button onClick={() => setStep('choice')} className="text-gray-400 hover:text-white mb-4">
                        ← Back
                    </button>
                    <h1 className="text-2xl md:text-3xl font-bold text-white">
                        Upload Your Resume
                    </h1>
                </div>

                <div className="flex-1 flex items-center justify-center p-6">
                    <div className="max-w-2xl w-full">
                        <label className="block">
                            <div className="border-2 border-dashed border-purple-500/30 rounded-2xl p-12 text-center hover:border-purple-500/50 transition-all cursor-pointer bg-slate-900/30">
                                <input
                                    type="file"
                                    accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                    disabled={isUploading}
                                />

                                {isUploading ? (
                                    <div className="flex flex-col items-center gap-4">
                                        <Loader2 size={48} className="text-purple-400 animate-spin" />
                                        <p className="text-gray-400">Analyzing your resume...</p>
                                    </div>
                                ) : (
                                    <>
                                        <Upload size={48} className="text-purple-400 mx-auto mb-4" />
                                        <h3 className="text-xl font-bold mb-2">Choose your resume file</h3>
                                        <p className="text-gray-400 mb-4">Click to browse your files</p>
                                        <p className="text-sm text-gray-500">PDF, PNG, JPG or WEBP · up to 5 MB</p>
                                    </>
                                )}
                            </div>
                        </label>

                        {uploadError && (
                            <div className="mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start gap-3">
                                <AlertCircle size={20} className="text-red-400 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-red-400 font-bold">Upload Failed</p>
                                    <p className="text-gray-400 text-sm">{uploadError}</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // Manual entry / edit screen
    if (step === 'form' && resumeData) {
        const update = (patch: Partial<ResumeData>) => setResumeData({ ...resumeData, ...patch });
        const updateItem = <K extends 'experience' | 'education' | 'projects'>(
            key: K,
            index: number,
            patch: Partial<ResumeData[K][number]>,
        ) => {
            const list = resumeData[key].map((item, i) => (i === index ? { ...item, ...patch } : item));
            update({ [key]: list } as Partial<ResumeData>);
        };
        const removeItem = (key: 'experience' | 'education' | 'projects', index: number) =>
            update({ [key]: resumeData[key].filter((_, i) => i !== index) } as Partial<ResumeData>);
        const field = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none';
        const sectionTitle = 'text-sm font-semibold uppercase tracking-wider text-slate-400';
        const addButton = 'text-sm font-medium text-sky-400 hover:text-sky-300';
        const removeButton = 'text-xs text-slate-500 hover:text-rose-400';

        return (
            <div className="h-full w-full flex flex-col bg-slate-950 text-white overflow-y-auto">
                <div className="p-4 md:p-6 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <button onClick={() => setStep('choice')} className="text-gray-400 hover:text-white mb-2 text-sm">
                            ← Back
                        </button>
                        <h1 className="text-2xl md:text-3xl font-bold text-white">Resume details</h1>
                        <p className="text-gray-500 text-sm mt-1">Fill in your details, then preview and enhance with AI.</p>
                    </div>
                    <button
                        onClick={() => setStep('preview')}
                        className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-lg flex items-center gap-2 transition-colors"
                    >
                        <span>Preview resume</span>
                        <ArrowRight size={16} />
                    </button>
                </div>

                <div className="flex-1 p-4 md:p-6">
                    <div className="max-w-3xl mx-auto space-y-8">
                        <section className="space-y-3">
                            <h2 className={sectionTitle}>Contact</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input className={field} placeholder="Full name" value={resumeData.name} onChange={(e) => update({ name: e.target.value })} />
                                <input className={field} placeholder="Email" type="email" value={resumeData.email} onChange={(e) => update({ email: e.target.value })} />
                                <input className={field} placeholder="Phone" value={resumeData.phone} onChange={(e) => update({ phone: e.target.value })} />
                                <input className={field} placeholder="Location" value={resumeData.location} onChange={(e) => update({ location: e.target.value })} />
                            </div>
                        </section>

                        <section className="space-y-3">
                            <h2 className={sectionTitle}>Summary</h2>
                            <textarea className={`${field} min-h-24`} placeholder="A short professional summary" value={resumeData.summary} onChange={(e) => update({ summary: e.target.value })} />
                        </section>

                        <section className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className={sectionTitle}>Experience</h2>
                                <button className={addButton} onClick={() => update({ experience: [...resumeData.experience, { company: '', title: '', duration: '', description: [] }] })}>+ Add role</button>
                            </div>
                            {resumeData.experience.map((exp, idx) => (
                                <div key={idx} className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <input className={field} placeholder="Title" value={exp.title} onChange={(e) => updateItem('experience', idx, { title: e.target.value })} />
                                        <input className={field} placeholder="Company" value={exp.company} onChange={(e) => updateItem('experience', idx, { company: e.target.value })} />
                                        <input className={field} placeholder="Duration" value={exp.duration} onChange={(e) => updateItem('experience', idx, { duration: e.target.value })} />
                                    </div>
                                    <textarea
                                        className={`${field} min-h-20`}
                                        placeholder="Achievements (one per line)"
                                        value={exp.description.join('\n')}
                                        onChange={(e) => updateItem('experience', idx, { description: e.target.value.split('\n') })}
                                    />
                                    <button className={removeButton} onClick={() => removeItem('experience', idx)}>Remove role</button>
                                </div>
                            ))}
                        </section>

                        <section className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className={sectionTitle}>Education</h2>
                                <button className={addButton} onClick={() => update({ education: [...resumeData.education, { school: '', degree: '', year: '' }] })}>+ Add education</button>
                            </div>
                            {resumeData.education.map((edu, idx) => (
                                <div key={idx} className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <input className={field} placeholder="Degree" value={edu.degree} onChange={(e) => updateItem('education', idx, { degree: e.target.value })} />
                                        <input className={field} placeholder="School" value={edu.school} onChange={(e) => updateItem('education', idx, { school: e.target.value })} />
                                        <input className={field} placeholder="Year" value={edu.year} onChange={(e) => updateItem('education', idx, { year: e.target.value })} />
                                    </div>
                                    <button className={removeButton} onClick={() => removeItem('education', idx)}>Remove education</button>
                                </div>
                            ))}
                        </section>

                        <section className="space-y-3">
                            <h2 className={sectionTitle}>Skills</h2>
                            <input
                                className={field}
                                placeholder="Comma-separated, e.g. Java, React, SQL"
                                value={resumeData.skills.join(', ')}
                                onChange={(e) => update({ skills: e.target.value.split(',').map((skill) => skill.trimStart()) })}
                            />
                        </section>

                        <section className="space-y-3 pb-6">
                            <div className="flex items-center justify-between">
                                <h2 className={sectionTitle}>Projects</h2>
                                <button className={addButton} onClick={() => update({ projects: [...resumeData.projects, { name: '', description: '', technologies: [] }] })}>+ Add project</button>
                            </div>
                            {resumeData.projects.map((project, idx) => (
                                <div key={idx} className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                                    <input className={field} placeholder="Project name" value={project.name} onChange={(e) => updateItem('projects', idx, { name: e.target.value })} />
                                    <textarea className={`${field} min-h-16`} placeholder="Description" value={project.description} onChange={(e) => updateItem('projects', idx, { description: e.target.value })} />
                                    <input
                                        className={field}
                                        placeholder="Technologies (comma-separated)"
                                        value={project.technologies.join(', ')}
                                        onChange={(e) => updateItem('projects', idx, { technologies: e.target.value.split(',').map((tech) => tech.trimStart()) })}
                                    />
                                    <button className={removeButton} onClick={() => removeItem('projects', idx)}>Remove project</button>
                                </div>
                            ))}
                        </section>
                    </div>
                </div>
            </div>
        );
    }

    // Preview Screen
    if (step === 'preview' && resumeData) {
        return (
            <div className="h-full w-full flex flex-col bg-slate-950 text-white overflow-y-auto">
                <div className="p-4 md:p-6 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl md:text-3xl font-bold text-white">
                            Your Resume
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Review and enhance your resume</p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <button
                            onClick={() => setStep('form')}
                            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg flex items-center gap-2 transition-colors"
                        >
                            <FileText size={16} />
                            <span>Edit</span>
                        </button>
                        <button
                            onClick={handleEnhance}
                            disabled={isEnhancing}
                            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                        >
                            {isEnhancing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                            <span>{isEnhancing ? 'Enhancing...' : 'AI Enhance'}</span>
                        </button>
                        <button
                            onClick={() => window.print()}
                            title="Opens the print dialog — choose “Save as PDF”"
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center gap-2 transition-colors"
                        >
                            <Download size={16} />
                            <span>Export PDF</span>
                        </button>
                    </div>
                </div>

                {enhanceError && (
                    <div role="alert" className="mx-4 mt-4 md:mx-6 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                        {enhanceError}
                    </div>
                )}

                <div className="flex-1 p-4 md:p-6">
                    <div id="resume-sheet" className="max-w-4xl mx-auto bg-white text-black p-6 md:p-12 rounded-lg shadow-2xl">
                        {/* Name & Contact */}
                        <div className="border-b-2 border-gray-800 pb-4 mb-6">
                            <h1 className="text-4xl font-bold mb-2">{resumeData.name || 'Your Name'}</h1>
                            <div className="flex flex-wrap gap-4 text-sm text-gray-600">
                                {resumeData.email && <span>{resumeData.email}</span>}
                                {resumeData.phone && <span>{resumeData.phone}</span>}
                                {resumeData.location && <span>{resumeData.location}</span>}
                            </div>
                        </div>

                        {/* Summary */}
                        {resumeData.summary && (
                            <div className="mb-6">
                                <h2 className="text-xl font-bold mb-2 text-gray-800">PROFESSIONAL SUMMARY</h2>
                                <p className="text-gray-700">{resumeData.summary}</p>
                            </div>
                        )}

                        {/* Experience */}
                        {resumeData.experience && resumeData.experience.length > 0 && (
                            <div className="mb-6">
                                <h2 className="text-xl font-bold mb-3 text-gray-800">EXPERIENCE</h2>
                                {resumeData.experience.map((exp, idx) => (
                                    <div key={idx} className="mb-4">
                                        <div className="flex justify-between items-start mb-1">
                                            <h3 className="font-bold text-gray-900">{exp.title}</h3>
                                            <span className="text-sm text-gray-600">{exp.duration}</span>
                                        </div>
                                        <p className="text-gray-700 mb-2">{exp.company}</p>
                                        <ul className="list-disc list-inside text-gray-700 space-y-1">
                                            {exp.description.filter((line) => line.trim()).map((desc, i) => (
                                                <li key={i}>{desc}</li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Education */}
                        {resumeData.education && resumeData.education.length > 0 && (
                            <div className="mb-6">
                                <h2 className="text-xl font-bold mb-3 text-gray-800">EDUCATION</h2>
                                {resumeData.education.map((edu, idx) => (
                                    <div key={idx} className="mb-2">
                                        <div className="flex justify-between">
                                            <span className="font-bold text-gray-900">{edu.degree}</span>
                                            <span className="text-gray-600">{edu.year}</span>
                                        </div>
                                        <p className="text-gray-700">{edu.school}</p>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Skills */}
                        {resumeData.skills && resumeData.skills.length > 0 && (
                            <div className="mb-6">
                                <h2 className="text-xl font-bold mb-3 text-gray-800">SKILLS</h2>
                                <div className="flex flex-wrap gap-2">
                                    {resumeData.skills.filter((skill) => skill.trim()).map((skill, idx) => (
                                        <span key={idx} className="px-3 py-1 bg-gray-200 text-gray-800 rounded-full text-sm">
                                            {skill}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Projects */}
                        {resumeData.projects && resumeData.projects.length > 0 && (
                            <div>
                                <h2 className="text-xl font-bold mb-3 text-gray-800">PROJECTS</h2>
                                {resumeData.projects.map((project, idx) => (
                                    <div key={idx} className="mb-3">
                                        <h3 className="font-bold text-gray-900">{project.name}</h3>
                                        <p className="text-gray-700 mb-1">{project.description}</p>
                                        <p className="text-sm text-gray-600">
                                            <strong>Technologies:</strong> {project.technologies.filter((tech) => tech.trim()).join(', ')}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return null;
};
