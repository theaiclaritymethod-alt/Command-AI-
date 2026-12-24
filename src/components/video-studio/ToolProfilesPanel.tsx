import * as React from 'react';
import { ExternalLink, X } from 'lucide-react';
import { VIDEO_TOOL_PROFILES } from '../../packages/domains/videoStudio.ts';
import { Button } from '../../packages/ui/components.tsx';

export function ToolProfilesPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/80"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              External Tool Profiles
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              HeyGen leads camera-shy presenter shots; Vibes AI, Flow, Symphony, and Arena cover B-roll and continuity.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close Tool Profiles">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {VIDEO_TOOL_PROFILES.map((tool) => (
            <div
              key={tool.id}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="font-display text-sm font-semibold text-white">
                    {tool.name}
                  </h4>
                  <p className="text-xs text-slate-400">{tool.category}</p>
                </div>
                <a
                  href={tool.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#60A5FA] hover:text-blue-300 whitespace-nowrap"
                >
                  <span>Open Tool</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                <div>
                  <p className="font-medium text-slate-200">Best For</p>
                  <ul className="mt-1 space-y-1 text-slate-400">
                    {tool.bestFor.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-slate-200">Avoid For</p>
                  <ul className="mt-1 space-y-1 text-slate-400">
                    {tool.avoidFor.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-3 text-xs">
                <p className="font-medium text-slate-200">Prompting &amp; Workflow Rules</p>
                <ul className="mt-1 space-y-1 text-slate-400">
                  {tool.promptStyle.map((rule) => (
                    <li key={rule}>• {rule}</li>
                  ))}
                  {tool.workflowSteps.map((step, idx) => (
                    <li key={step} className="text-slate-300">
                      {idx + 1}. {step}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
