import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  CaretLeft,
  House,
  Plus,
  Receipt,
  SquaresFour,
  Target,
  Wallet,
  type IconWeight,
} from "@phosphor-icons/react";
import { Toaster } from "sonner";
import { formatISODate } from "@/lib/finance/format";
import { hydrateFinance, useFinance } from "@/lib/finance/store";
import type { View, Transaction, Goal, Account, Category } from "@/lib/finance/types";
import { cn } from "@/lib/cn";
import { ClockProvider, UIProvider, type TxPreset } from "./context";
import { Panels, type Panel } from "./panels";
import { Bone } from "./ui";
import {
  AccountsView,
  BudgetsView,
  ClassesView,
  FlowView,
  GoalsView,
  MoreView,
  Overview,
  ReportsView,
  SettingsView,
  LegalView,
} from "./views";

const PRIMARY: { id: View; label: string; icon: typeof House }[] = [
  { id: "home", label: "Início", icon: House },
  { id: "flow", label: "Extrato", icon: Receipt },
  { id: "budgets", label: "Orçamento", icon: Wallet },
  { id: "goals", label: "Metas", icon: Target },
  { id: "more", label: "Mais", icon: SquaresFour },
];

function CaixaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 140" className={className} aria-hidden>
      <defs>
        <linearGradient id="mf-rim" x1="20" y1="12" x2="120" y2="128">
          <stop offset="0" stopColor="#fff4b0" />
          <stop offset="0.45" stopColor="#f0b429" />
          <stop offset="1" stopColor="#c47d00" />
        </linearGradient>
        <radialGradient id="mf-face" cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ffe56a" />
          <stop offset="0.55" stopColor="#f5c518" />
          <stop offset="1" stopColor="#e39b00" />
        </radialGradient>
      </defs>
      <circle cx="70" cy="70" r="62" fill="url(#mf-rim)" />
      <circle cx="70" cy="70" r="50" fill="url(#mf-face)" />
      <circle cx="70" cy="70" r="40" fill="none" stroke="#fff6c2" strokeWidth="3" />
      <path
        d="M84 52c-8-8-28-6-28 8 0 16 32 8 32 24 0 12-18 16-30 8"
        fill="none"
        stroke="#8a5a00"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path d="M70 42v56" stroke="#8a5a00" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

function Splash() {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center bg-foam px-6 text-ink">
      <div className="flex w-full max-w-[18rem] -translate-y-6 flex-col items-center text-center">
        <div className="splash-stage">
          <div className="splash-coin">
            <CaixaMark className="block h-32 w-32" />
          </div>
        </div>
        <p className="splash-title mt-8 w-full text-center text-4xl font-semibold leading-none tracking-tight">Minhas Finanças</p>
        <p className="splash-sub mt-3 w-full text-center text-sm leading-none text-ink/60">Abrindo suas finanças.</p>
        <span className="splash-bar" aria-hidden>
          <span className="splash-bar-fill" />
        </span>
      </div>
    </main>
  );
}

const TITLES: Partial<Record<View, string>> = {
  flow: "Extrato",
  budgets: "Orçamento",
  goals: "Metas",
  accounts: "Contas",
  reports: "Relatórios",
  classes: "Categorias",
  settings: "Ajustes",
  legal: "Termos e direitos",
  more: "Mais",
};

function ScreenSkeleton({ view }: { view: View }) {
  if (view === "home") {
    return (
      <div className="flex flex-col gap-4" aria-hidden>
        <div className="flex items-center gap-3">
          <Bone className="size-11 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-4 w-32" />
            <Bone className="h-3 w-20" />
          </div>
        </div>
        <Bone className="h-40 w-full rounded-3xl" />
        <div className="grid grid-cols-2 gap-3">
          <Bone className="h-36 rounded-3xl" />
          <Bone className="h-36 rounded-3xl" />
          <Bone className="h-36 rounded-3xl" />
          <Bone className="h-36 rounded-3xl" />
        </div>
        <Bone className="h-4 w-24" />
        <Bone className="h-14 w-full" />
        <Bone className="h-14 w-full" />
        <Bone className="h-14 w-full" />
      </div>
    );
  }
  if (view === "budgets" || view === "goals" || view === "accounts" || view === "reports") {
    return (
      <div className="flex flex-col gap-3" aria-hidden>
        <Bone className="h-10 w-40" />
        <Bone className="h-28 w-full rounded-3xl" />
        <Bone className="h-28 w-full rounded-3xl" />
        <Bone className="h-28 w-full rounded-3xl" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Bone className="h-11 w-full" />
      <Bone className="h-16 w-full" />
      <Bone className="h-16 w-full" />
      <Bone className="h-16 w-full" />
      <Bone className="h-16 w-full" />
    </div>
  );
}

function Shell() {
  const view = useFinance((s) => s.view);
  const setView = useFinance((s) => s.setView);
  const [panel, setPanel] = useState<Panel | null>(null);
  const today = useMemo(() => new Date(), []);
  const clock = useMemo(() => ({ today, todayISO: formatISODate(today) }), [today]);
  const ui = useMemo(
    () => ({
      openTx: (preset?: TxPreset) => setPanel({ kind: "tx", presetType: preset?.type, presetAccountId: preset?.accountId }),
      editTx: (tx: Transaction) => setPanel({ kind: "tx", tx }),
      openBudget: (month: string, categoryId?: string) => setPanel({ kind: "budget", month, categoryId }),
      openGoal: (goal?: Goal) => setPanel({ kind: "goal", goal }),
      openContribute: (goalId: string) => setPanel({ kind: "contribute", goalId }),
      openAccount: (account?: Account) => setPanel({ kind: "account", account }),
      openCategory: (category?: Category) => setPanel({ kind: "category", category }),
    }),
    [],
  );

  const moreActive = view === "more" || view === "accounts" || view === "reports" || view === "classes" || view === "settings" || view === "legal";
  const tab = moreActive ? 4 : Math.max(0, PRIMARY.findIndex((item) => item.id === view));
  const ready = useFinance((s) => s.ready);
  const [boot, setBoot] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setBoot(false), 240);
    return () => window.clearTimeout(t);
  }, []);
  const loading = boot || !ready;

  return (
    <ClockProvider value={clock}>
      <UIProvider value={ui}>
        <div className="min-h-dvh bg-deep md:py-4">
          <div className="relative mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-foam md:h-[min(920px,100dvh)] md:rounded-[2rem]">
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(9.75rem+env(safe-area-inset-bottom))]">
              <div key={view} className="screen-swap">
              {view !== "home" && TITLES[view] ? (
                <div className="mb-4">
                  <div className="flex items-center gap-2">
                    {view === "accounts" || view === "reports" || view === "classes" || view === "settings" || view === "legal" ? (
                      <button
                        type="button"
                        className="grid size-11 place-items-center rounded-full bg-paper text-ink ring-1 ring-inset ring-mist active:scale-[0.96]"
                        aria-label="Voltar"
                        onClick={() => setView(view === "legal" ? "settings" : "more")}
                      >
                        <CaretLeft className="size-5" weight="bold" />
                      </button>
                    ) : null}
                    <h1 className="text-3xl font-semibold tracking-tight text-ink">{TITLES[view]}</h1>
                  </div>
                </div>
              ) : null}
              {loading ? (
                <ScreenSkeleton view={view} />
              ) : (
                <div key="ready">
              {view === "home" ? <Overview /> : null}
              {view === "flow" ? <FlowView /> : null}
              {view === "budgets" ? <BudgetsView /> : null}
              {view === "goals" ? <GoalsView /> : null}
              {view === "accounts" ? <AccountsView /> : null}
              {view === "reports" ? <ReportsView /> : null}
              {view === "classes" ? <ClassesView /> : null}
              {view === "settings" ? <SettingsView /> : null}
              {view === "legal" ? <LegalView /> : null}
              {view === "more" ? <MoreView /> : null}
                </div>
              )}
              </div>
            </div>
            <button
              type="button"
              aria-label="Novo lançamento"
              className="fab-in absolute right-4 z-30 grid size-14 place-items-center rounded-full bg-leaf text-paper active:scale-90"
              style={{ bottom: "calc(5.85rem + env(safe-area-inset-bottom))" }}
              onClick={() => ui.openTx()}
            >
              <Plus className="size-6" weight="bold" />
            </button>
            <nav className="absolute inset-x-3 z-30" style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
              <div className="overflow-hidden rounded-[1.75rem] bg-paper p-1.5 ring-1 ring-inset ring-mist">
              <div className="relative grid h-14 grid-cols-5">
                <span className="tab-thumb" style={{ left: `${tab * 20}%` }} aria-hidden />
                {PRIMARY.map((item) => {
                  const active = item.id === "more" ? moreActive : view === item.id;
                  const weight: IconWeight = active ? "fill" : "bold";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={item.label}
                      className="tab-btn relative z-10 grid place-items-center px-1"
                      onClick={() => setView(item.id)}
                    >
                      <span className="relative flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-2xl">
                        <item.icon className={cn("size-5 shrink-0", active ? "boop text-leaf" : "text-moss")} weight={weight} />
                        <span className={cn("text-[10px] font-medium leading-none", active ? "text-leaf" : "text-moss")}>{item.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              </div>
            </nav>
            <Panels panel={panel} onClose={() => setPanel(null)} />
            <Toaster
              theme="dark"
              position="top-center"
              toastOptions={{
                style: {
                  background: "var(--color-paper)",
                  color: "var(--color-ink)",
                  border: "1px solid var(--color-mist)",
                },
              }}
            />
          </div>
        </div>
      </UIProvider>
    </ClockProvider>
  );
}

function OpenError({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-foam px-6 text-center text-ink">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Não deu para abrir.</h1>
        <p className="mt-2 text-sm text-moss">O livro neste aparelho veio quebrado. Dá para recomeçar com o mês de exemplo.</p>
        <button type="button" className="mt-6 h-12 rounded-full bg-leaf px-5 text-sm font-semibold text-paper" onClick={onRetry}>
          Recomeçar
        </button>
      </div>
    </main>
  );
}

class Gate extends Component<{ children: ReactNode; onReset: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <OpenError
          onRetry={() => {
            this.props.onReset();
            this.setState({ failed: false });
          }}
        />
      );
    }
    return this.props.children;
  }
}

export function SoldoApp() {
  const [phase, setPhase] = useState<"splash" | "app">("splash");

  useEffect(() => {
    let live = true;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const timer = window.setTimeout(() => {
      if (live) setPhase("app");
    }, reduce ? 200 : 2400);
    void hydrateFinance().catch(() => {});
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (phase === "splash") return <Splash />;
  return (
    <Gate
      onReset={() => {
        try {
          window.localStorage.removeItem("soldo-v1");
        } catch {
          /* ignore */
        }
        window.location.reload();
      }}
    >
      <Shell />
    </Gate>
  );
}
