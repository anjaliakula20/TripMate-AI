import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { CURRICULUM_OBJECTIVES } from '../data/curriculum';

export function CurriculumView() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [artifactIndex, setArtifactIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const objective = CURRICULUM_OBJECTIVES[selectedIndex];
  const artifact = objective.artifacts[artifactIndex] ?? objective.artifacts[0];

  const handleSelectObjective = (idx: number) => {
    setSelectedIndex(idx);
    setArtifactIndex(0);
  };

  const handleCopy = () => {
    if (!artifact) return;
    navigator.clipboard?.writeText(artifact.code);
    setCopiedKey(artifact.filename);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownload = () => {
    if (!artifact) return;
    const blob = new Blob([artifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = artifact.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 lg:px-10 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-medium text-slate-500">
          Five-Stage Engineering Syllabus · Reference Blueprints
        </p>
        <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
          Course Curriculum &amp; System Blueprints
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
          Explore each objective step by step alongside downloadable FastAPI, Pydantic, LangGraph,
          PostgreSQL checkpointing, and Docker reference files mapped directly to this live app.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Objective Selector */}
        <nav className="lg:col-span-4 space-y-1.5" aria-label="Course objectives">
          {CURRICULUM_OBJECTIVES.map((obj, idx) => {
            const active = idx === selectedIndex;
            return (
              <button
                key={obj.number}
                type="button"
                onClick={() => handleSelectObjective(idx)}
                className={`w-full text-left px-4 py-3.5 rounded-lg border transition-colors ${
                  active
                    ? 'bg-white border-blue-600 text-slate-900'
                    : 'bg-transparent border-transparent hover:bg-white hover:border-slate-200 text-slate-700'
                }`}
              >
                <div
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-blue-700 font-medium' : 'text-slate-500'
                  }`}
                >
                  Objective {obj.number}
                </div>
                <div className="mt-1 text-sm font-medium leading-snug">{obj.title}</div>
              </button>
            );
          })}
        </nav>

        {/* Objective Detail + Artifact */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Objective {objective.number} of 05
              </div>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">{objective.title}</h2>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                {objective.description}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs font-medium text-slate-500">Key Deliverable</div>
                <p className="mt-1 text-slate-800 leading-relaxed">{objective.deliverable}</p>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Live App Mapping</div>
                <p className="mt-1 text-slate-800 leading-relaxed">{objective.liveMapping}</p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500">Targeted Skills</div>
              <p className="mt-1.5 text-sm text-slate-700">{objective.skills.join(' · ')}</p>
            </div>
          </div>

          {artifact && (
            <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-slate-900">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {objective.artifacts.map((art, idx) => (
                    <button
                      key={art.filename}
                      type="button"
                      onClick={() => setArtifactIndex(idx)}
                      className={`px-3 py-1.5 rounded-md font-mono text-xs whitespace-nowrap shrink-0 transition-colors ${
                        idx === artifactIndex
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {art.filename}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {copiedKey === artifact.filename ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download
                  </button>
                </div>
              </div>
              <div className="px-4 py-2 text-xs text-slate-400 border-b border-slate-800/80">
                {artifact.description}
              </div>
              <pre className="p-4 overflow-x-auto text-xs leading-relaxed font-mono text-slate-200">
                <code>{artifact.code}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
