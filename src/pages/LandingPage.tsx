import * as React from 'react';
import { ArrowRight, CheckCircle2, Layers, ShieldCheck, Users } from 'lucide-react';
import { Button } from '../packages/ui/components.tsx';
import { useRouter } from '../packages/shared/router.tsx';
import { useAuth } from '../packages/auth/AuthContext.tsx';
import { WORKFORCE_ROSTER } from '../packages/agents/roster.ts';
import { WORKFLOW_STAGES } from '../packages/workflow/stages.ts';
import { HoloHeadquarters3D } from '../components/command-deck/HoloHeadquarters3D.tsx';
import { CommandLogo } from '../components/command-ui/CommandLogo.tsx';

export function LandingPage() {
  const { navigate } = useRouter();
  const { user } = useAuth();

  const handleGetStarted = () => {
    navigate(user ? '/dashboard' : '/login');
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#050B18] text-slate-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-sky-400/10 bg-[#050B18]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="whitespace-nowrap shrink-0"
          >
            <CommandLogo size="sm" tagline={false} intro />
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a
              href="#deck-preview"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              3D Deck
            </a>
            <a
              href="#architecture"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#workflow"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#workforce"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Workforce
            </a>
            <a
              href="#security"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Governance
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Button onClick={handleGetStarted} size="md">
              {user ? 'Open Workspace' : 'Get Started'}
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Cinematic Brand Opening Stage matching reference */}
        <section
          className="relative flex min-h-[78vh] flex-col items-center justify-center overflow-hidden px-6 py-24 text-center"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(30, 86, 152, 0.42) 0%, rgba(10, 24, 48, 0.85) 52%, #050B18 100%)',
          }}
        >
          <div className="ambient-grid pointer-events-none absolute inset-0 opacity-30" />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
            style={{
              background: 'linear-gradient(to top, #050B18, transparent)',
            }}
          />

          <div className="relative z-10 flex w-full max-w-4xl flex-col items-center px-1">
            <CommandLogo size="xl" intro tagline layout="row" className="flex-col sm:flex-row" />

            <p className="mt-8 max-w-[92vw] font-mono text-[10px] font-medium tracking-[0.14em] text-[#7D9EC4] uppercase a-fade sm:mt-10 sm:text-[11px] sm:tracking-[0.34em]">
              Dynamic 3D Intelligent Operations Headquarters · V4.2
            </p>

            <button
              type="button"
              onClick={handleGetStarted}
              className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-sky-300/35 bg-white/10 px-7 py-3 text-xs font-semibold tracking-[0.22em] text-white uppercase backdrop-blur-md transition-all hover:border-sky-300/70 hover:bg-sky-400/20 hover:shadow-[0_0_30px_-6px_rgba(56,189,248,0.65)] cursor-pointer"
            >
              <span>Enter Command Centre</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* Live 3D Headquarters Deck Preview */}
        <section id="deck-preview" className="border-t border-sky-400/10 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-5">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#38BDF8]">
                  CommandAI
                </p>
                <h1
                  className="mt-3 font-display font-bold tracking-tight text-white"
                  style={{ fontSize: 'clamp(2rem, 3.4vw, 3rem)', lineHeight: 1.1, textWrap: 'balance' }}
                >
                  Your AI Company. One Command Away.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-400">
                  Issue a single strategic mission to your Executive Director. CommandAI creates the project, structures the work across 11 specialist roles, tracks progress through six operational stages, and prepares deliverables for your approval.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-4">
                  <Button size="lg" onClick={handleGetStarted}>
                    Open Headquarters
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mt-10 grid grid-cols-3 gap-6 border-t border-slate-800 pt-8">
                  <div>
                    <p className="font-mono text-xl font-semibold tabular-nums text-white">1</p>
                    <p className="mt-1 text-xs text-slate-400">Executive Director interface</p>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-semibold tabular-nums text-white">11</p>
                    <p className="mt-1 text-xs text-slate-400">Specialist company roles</p>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-semibold tabular-nums text-white">6</p>
                    <p className="mt-1 text-xs text-slate-400">Structured workflow stages</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="relative h-[430px] overflow-hidden rounded-2xl border border-sky-400/20 bg-[#040914] shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9)] lg:h-[500px]">
                  <HoloHeadquarters3D
                    autoOrbit
                    showHud
                    className="h-full w-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architecture Section */}
        <section id="architecture" className="border-t border-slate-800/80 bg-[#050B18] py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                Built as an operating system, not a chat thread
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Founders should not manage eleven separate prompt windows. You communicate with one Executive Director; the operating system coordinates specialists behind the scenes.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur-md">
                <Users className="h-5 w-5 text-[#38BDF8]" />
                <h3 className="mt-4 text-base font-semibold text-white">
                  Single Executive Interface
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Issue company-level goals once. The Executive Director translates intent into scoped projects and coordinates specialist execution.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur-md">
                <Layers className="h-5 w-5 text-[#38BDF8]" />
                <h3 className="mt-4 text-base font-semibold text-white">
                  Deterministic Workflow Stages
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Every deliverable moves cleanly from Planning and Research through Content, Creative, QA, and final Founder Approval.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur-md">
                <ShieldCheck className="h-5 w-5 text-[#38BDF8]" />
                <h3 className="mt-4 text-base font-semibold text-white">
                  Approval Center Governance
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Nothing ships without explicit human review. Inspect QA-verified deliverables and approve with full audit logging.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Pipeline Section */}
        <section id="workflow" className="border-t border-slate-800/80 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                  Six-stage execution pipeline
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Every mission flows through a structured production board from intake to sign-off.
                </p>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {WORKFLOW_STAGES.map((item, idx) => (
                <div
                  key={item.stage}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <p className="font-mono text-xs tabular-nums text-slate-500">
                    0{idx + 1}
                  </p>
                  <h3 className="mt-2 text-sm font-semibold text-white">{item.stage}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {item.summary}
                  </p>
                  <p className="mt-4 text-xs text-slate-500">Lead: {item.leadRole}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Workforce Roster Preview */}
        <section id="workforce" className="border-t border-slate-800/80 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                Complete 11-role executive and specialist roster
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Pre-structured departments aligned to your business profile, brand voice, and primary company goal.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFORCE_ROSTER.map((role) => (
                <div
                  key={role.roleKey}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{role.name}</h3>
                    {role.isExecutive ? (
                      <span className="text-xs font-medium text-[#38BDF8]">Primary</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{role.department}</p>
                  <p className="mt-3 text-xs leading-relaxed text-slate-400">
                    {role.mandate}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Security / Final CTA */}
        <section id="security" className="border-t border-slate-800/80 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="flex flex-col items-start justify-between gap-8 rounded-xl border border-slate-800 bg-slate-900/80 p-8 md:flex-row md:items-center lg:p-12">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                  Ready to command your company?
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Tenant-isolated data storage, role-based workspace controls, and complete audit logging built in from day one.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Protected tenant workspace
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Persistent session state
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Zero-trust database rules
                  </span>
                </div>
              </div>
              <Button size="lg" onClick={handleGetStarted}>
                Enter Command Centre
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <span>CommandAI — AI Business Operating System</span>
          <span>© {new Date().getFullYear()} CommandAI. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}
