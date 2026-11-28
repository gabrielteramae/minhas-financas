import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  ArrowsLeftRight,
  Bank,
  ChartLine,
  Eye,
  EyeSlash,
  Gear,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Receipt,
  Tag,
  Target,
  Trash,
  ShieldCheck,
  Wallet,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useFinance } from "@/lib/finance/store";
import {
  balances,
  byCategory,
  accountMonth,
  granularityFor,
  goalSaved,
  seriesFor,
  spentInMonth,
  splitPeriod,
  sumFlow,
  upcoming,
  makePeriod,
} from "@/lib/finance/calc";
import {
  addDaysISO,
  addMonthsISO,
  brl,
  monthKey,
  monthKeyFromISO,
  monthLabelFromKey,
  shortDate,
  dayHeading,
  uid,
} from "@/lib/finance/format";
import { ACCOUNT_TYPE_LABEL, TX_LABEL } from "@/lib/finance/labels";
import type { Category, Transaction } from "@/lib/finance/types";
import { cn } from "@/lib/cn";
import { FlowChart, SharePie } from "./charts";
import { useClock, useUI } from "./context";
import { Chevron, Icon, toneClass, toneStroke } from "./icons";
import { Button, Card, Chip, Collapse, Empty, fieldClass, Kicker, Money } from "./ui";

function useFlip(root: RefObject<HTMLElement | null>, token: string) {
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const next = new Map<string, number>();
    for (const item of node.querySelectorAll<HTMLElement>("[data-flip]")) {
      const id = item.dataset.flip;
      if (!id) continue;
      const top = item.getBoundingClientRect().top;
      next.set(id, top);
      const prev = last.current.get(id);
      if (!reduce && prev != null && Math.abs(prev - top) > 1 && Math.abs(prev - top) < 72) {
        const dy = prev - top;
        item.getAnimations().forEach((anim) => anim.cancel());
        item.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], {
          duration: 220,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      }
    }
    last.current = next;
  }, [root, token]);
}

export function usePeriod() {
  const mode = useFinance((s) => s.rangeMode);
  const offset = useFinance((s) => s.monthOffset);
  const txs = useFinance((s) => s.transactions);
  const { today, todayISO } = useClock();
  return useMemo(() => {
    let earliest: string | undefined;
    for (const t of txs) if (!earliest || t.date < earliest) earliest = t.date;
    const period = makePeriod(mode, offset, today, earliest);
    const parts = splitPeriod(period.start, period.end, todayISO);
    return { ...period, ...parts };
  }, [mode, offset, txs, today, todayISO]);
}

export function PeriodBar({ compact = false }: { compact?: boolean }) {
  const mode = useFinance((s) => s.rangeMode);
  const offset = useFinance((s) => s.monthOffset);
  const setRangeMode = useFinance((s) => s.setRangeMode);
  const setMonthOffset = useFinance((s) => s.setMonthOffset);
  const shiftMonth = useFinance((s) => s.shiftMonth);
  const period = usePeriod();
  const modes = [
    { id: "month" as const, label: "Mês" },
    { id: "d90" as const, label: "90 dias" },
    { id: "m12" as const, label: "12 meses" },
    { id: "all" as const, label: "Tudo" },
  ];
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Período anterior"
          onClick={() => shiftMonth(-1)}
          disabled={mode === "month" && offset <= -36}
          className="press grid size-11 place-items-center rounded-full bg-paper text-fg disabled:opacity-30"
        >
          <Chevron className="size-5" />
        </button>
        <p className="flex-1 text-center font-serif text-lg text-fg">{period.label}</p>
        <button
          type="button"
          aria-label="Próximo período"
          onClick={() => shiftMonth(1)}
          disabled={mode === "month" && offset >= 1}
          className="press grid size-11 place-items-center rounded-full bg-paper text-fg disabled:opacity-30"
        >
          <Chevron dir="right" className="size-5" />
        </button>
      </div>
      {compact ? null : (
      <div className="mt-3 flex flex-wrap gap-2 p-1">
        {modes.map((item) => (
          <Chip
            key={item.id}
            active={mode === item.id}
            onClick={() => {
              setRangeMode(item.id);
              if (item.id === "month") setMonthOffset(0);
            }}
          >
            {item.label}
          </Chip>
        ))}
      </div>
      )}
    </div>
  );
}

function Meter({ realized, scheduled, limit }: { realized: number; scheduled: number; limit: number }) {
  const base = limit > 0 ? limit : realized + scheduled || 1;
  const over = limit > 0 && realized + scheduled > limit;
  const rw = Math.min(100, (realized / base) * 100);
  const sw = Math.min(100 - rw, (scheduled / base) * 100);
  return (
    <div className="h-2 rounded-full bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={limit || realized} aria-valuenow={Math.round(realized)}>
      <div className="h-full overflow-hidden rounded-full">
        <div className="h-full" style={{ width: `${Math.min(100, rw + sw)}%` }}>
          <div className="flex h-full">
            <div className={cn("h-full", over ? "bg-clay" : "bg-sage")} style={{ width: rw + sw > 0 ? `${(rw / (rw + sw)) * 100}%` : "0%" }} />
            <div className="h-full bg-gold/45" style={{ width: rw + sw > 0 ? `${(sw / (rw + sw)) * 100}%` : "0%" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function Overview() {
  const ledger = useFinance();
  const setView = useFinance((s) => s.setView);
  const hideHint = useFinance((s) => s.hideHint);
  const resetDemo = useFinance((s) => s.resetDemo);
  const { today, todayISO } = useClock();
  const ui = useUI();
  const period = usePeriod();
  const [hidden, setHidden] = useState(false);
  const picture = useMemo(() => {
    const nowFlow = sumFlow(ledger.transactions, period.realized);
    const soon = upcoming(ledger.transactions, todayISO).slice(0, 1);
    const recent = ledger.transactions
      .filter((t) => t.date <= todayISO && t.type !== "transfer")
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      .slice(0, 3);
    return { nowFlow, soon, recent };
  }, [ledger, period, todayISO]);
  const { nowFlow, soon, recent } = picture;

  const hello = today.getHours() < 12 ? "Bom dia" : today.getHours() < 18 ? "Boa tarde" : "Boa noite";
  const mask = hidden ? "R$ ••••" : null;

  if (ledger.origin === "empty" && ledger.transactions.length === 0) {
    return (
      <Empty
        title="Comece por aqui"
        body="Faça seus lançamentos, cadastros, saldos e tudo mais."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => ui.openTx()}>Primeiro lançamento</Button>
            <Button variant="ghost" onClick={() => resetDemo(today)}>
              Carregar exemplo
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="rise flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-paper">GC</span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold tracking-tight text-ink">Olá, Gabriel</p>
          <p className="text-sm text-moss">{hello}</p>
        </div>
      </div>

      {ledger.origin === "demo" && !ledger.hintHidden ? (
        <div className="flex items-center gap-3">
          <p className="flex-1 text-sm text-moss">Números de exemplo. Só neste aparelho.</p>
          <button type="button" className="grid size-11 shrink-0 place-items-center text-moss" aria-label="Dispensar aviso" onClick={hideHint}>
            <X className="size-4" weight="bold" />
          </button>
        </div>
      ) : null}

      <div className="flex min-h-40 flex-col justify-between rounded-3xl bg-paper p-5 ring-1 ring-inset ring-mist">
        <span className="flex w-full items-center justify-between">
          <button
            type="button"
            aria-label={hidden ? "Mostrar gasto" : "Ocultar gasto"}
            className="hit grid size-11 place-items-center rounded-full text-leaf"
            onClick={() => setHidden((v) => !v)}
          >
            <span key={hidden ? "off" : "on"} className="pop-in grid place-items-center">
              {hidden ? <EyeSlash className="size-5" weight="bold" /> : <Eye className="size-5" weight="bold" />}
            </span>
          </button>
          <button type="button" className="text-sm font-medium text-leaf" onClick={() => setView("accounts")}>
            Contas
          </button>
        </span>
        <span key={hidden ? "off" : "on"} className="pop-in">
          <span className="block text-sm text-moss">Gasto do mês</span>
          {mask ? (
            <span className="mt-1 block text-4xl font-semibold tracking-tight text-ink">{mask}</span>
          ) : (
            <Money value={nowFlow.expense} intent="neutral" display className="mt-1 text-4xl leading-none" />
          )}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Shortcut icon={Receipt} label="Extrato" onClick={() => setView("flow")} />
        <Shortcut icon={Wallet} label="Orçamento" onClick={() => setView("budgets")} />
        <Shortcut icon={Target} label="Metas" onClick={() => setView("goals")} />
        <Shortcut icon={ChartLine} label="Relatórios" onClick={() => setView("reports")} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Shortcut icon={Bank} label="Contas" compact onClick={() => setView("accounts")} />
        <Shortcut icon={Tag} label="Categorias" compact onClick={() => setView("classes")} />
        <Shortcut icon={Gear} label="Ajustes" compact onClick={() => setView("settings")} />
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Últimos</h2>
          <button type="button" className="text-sm font-medium text-leaf" onClick={() => setView("flow")}>
            Extrato
          </button>
        </div>
        <div className="flex flex-col">
          {recent.map((tx) => {
            const cat = ledger.categories.find((c) => c.id === tx.categoryId);
            return (
              <button key={tx.id} type="button" className="flex items-center gap-3 py-3 text-left" onClick={() => setView("flow")}>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-paper leading-none text-leaf ring-1 ring-inset ring-mist">
                  <Icon name={cat?.icon ?? "spark"} className="size-5" weight="fill" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{tx.note || cat?.name || TX_LABEL[tx.type]}</span>
                  <span className="block truncate text-xs text-moss">
                    {cat?.name ?? TX_LABEL[tx.type]} · {shortDate(tx.date)}
                  </span>
                </span>
                <span className={cn("text-sm font-medium tabular-nums", tx.type === "expense" ? "text-clay" : "text-sage")}>
                  {mask ?? `${tx.type === "expense" ? "− " : "+ "}${brl(tx.amount)}`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {soon[0] ? (
        <button type="button" className="flex items-center justify-between gap-3 rounded-3xl bg-paper px-4 py-4 text-left ring-1 ring-inset ring-mist" onClick={() => setView("flow")}>
          <span>
            <span className="block text-sm text-moss">Próximo</span>
            <span className="mt-0.5 block text-sm font-medium text-ink">{soon[0].note || TX_LABEL[soon[0].type]}</span>
          </span>
          <span className="text-right text-sm text-moss">
            {shortDate(soon[0].date)}
            <span className="mt-0.5 block font-medium text-ink">{mask ?? brl(soon[0].amount, { cents: false })}</span>
          </span>
        </button>
      ) : null}

      <p className="text-center text-sm text-moss">
        {mask ? "Valores ocultos." : <>Neste mês entrou {brl(nowFlow.income, { cents: false })} e saiu {brl(nowFlow.expense, { cents: false })}.</>}
      </p>
    </div>
  );
}

function Shortcut({
  icon: IconGlyph,
  label,
  onClick,
  compact,
}: {
  icon: typeof Receipt;
  label: string;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "hit flex flex-col items-start justify-between rounded-3xl bg-paper p-4 text-left ring-1 ring-inset ring-mist",
        compact ? "min-h-28" : "min-h-36",
      )}
      onClick={onClick}
    >
      <span className="boop grid size-7 place-items-center leading-none">
        <IconGlyph className="size-6 text-leaf" weight="bold" />
      </span>
      <span className="text-[15px] font-medium leading-tight text-ink">{label}</span>
    </button>
  );
}

function TxMark({ tx, categories }: { tx: Transaction; categories: Category[] }) {
  if (tx.type === "transfer") {
    return (
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mist leading-none text-moss">
        <ArrowsLeftRight className="size-4" weight="fill" />
      </span>
    );
  }
  const cat = categories.find((c) => c.id === tx.categoryId);
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mist leading-none text-leaf">
      <Icon name={cat?.icon ?? "spark"} className="size-4" />
    </span>
  );
}

export function FlowView() {
  const txs = useFinance((s) => s.transactions);
  const accounts = useFinance((s) => s.accounts);
  const categories = useFinance((s) => s.categories);
  const flow = useFinance((s) => s.flow);
  const setFlow = useFinance((s) => s.setFlow);
  const removeTx = useFinance((s) => s.removeTx);
  const addTx = useFinance((s) => s.addTx);
  const ui = useUI();
  const { todayISO } = useClock();
  const period = usePeriod();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [moreFilters, setMoreFilters] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = txs.filter((t) => {
    if (flow.periodOnly && (t.date < period.start || t.date > period.end)) return false;
    if (flow.type !== "all" && t.type !== flow.type) return false;
    if (flow.categoryId !== "all" && t.categoryId !== flow.categoryId) return false;
    if (flow.accountId !== "all" && t.accountId !== flow.accountId && t.toAccountId !== flow.accountId) return false;
    const q = flow.q.trim().toLowerCase();
    if (q) {
      const cat = categories.find((c) => c.id === t.categoryId)?.name.toLowerCase() ?? "";
      if (!t.note.toLowerCase().includes(q) && !cat.includes(q)) return false;
    }
    return true;
  });
  const flipToken = `${flow.sort}:${flow.type}:${flow.categoryId}:${flow.accountId}:${flow.periodOnly}`;
  useFlip(listRef, flipToken);
  const amountSorted = filtered.slice().sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date));
  const upcomingItems = filtered
    .filter((t) => t.date > todayISO)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const pastItems = filtered
    .filter((t) => t.date <= todayISO)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const groups: { key: string; items: Transaction[] }[] = [];
  const pushGroup = (tx: Transaction) => {
    const last = groups[groups.length - 1];
    if (!last || last.key !== tx.date) groups.push({ key: tx.date, items: [tx] });
    else last.items.push(tx);
  };
  if (flow.sort === "amount") groups.push({ key: "maiores", items: amountSorted });
  else {
    for (const tx of upcomingItems) pushGroup(tx);
    for (const tx of pastItems) pushGroup(tx);
  }

  return (
    <div className="rise flex flex-col gap-4">
      <PeriodBar />
      <div className="flex items-end justify-between gap-3">
        <p className="text-sm text-muted">{filtered.length} lançamentos</p>
      </div>
      <div className="relative">
        <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" weight="bold" />
        <input
          className={cn(fieldClass, "pl-10")}
          placeholder="Buscar por nome"
          value={flow.q}
          onChange={(e) => setFlow({ q: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap gap-2 p-1">
        {(
          [
            ["all", "Tudo"],
            ["expense", "Saídas"],
            ["income", "Entradas"],
            ["transfer", "Transferências"],
          ] as const
        ).map(([id, label]) => (
          <Chip key={id} active={flow.type === id} onClick={() => setFlow({ type: id })}>
            {label}
          </Chip>
        ))}
        <Chip active={moreFilters} onClick={() => setMoreFilters((v) => !v)}>
          Filtros
        </Chip>
      </div>
      {flow.categoryId !== "all" ? (
        <button type="button" className="text-left text-sm text-leaf" onClick={() => setFlow({ categoryId: "all" })}>
          {categories.find((c) => c.id === flow.categoryId)?.name ?? "Categoria"} · tirar filtro.
        </button>
      ) : null}
      <Collapse open={moreFilters}>
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex flex-wrap gap-2 p-1">
            <Chip active={!flow.periodOnly} onClick={() => setFlow({ periodOnly: !flow.periodOnly })}>
              {flow.periodOnly ? "Só este período" : "Histórico todo"}
            </Chip>
            <Chip active={flow.sort === "amount"} onClick={() => setFlow({ sort: flow.sort === "amount" ? "recent" : "amount" })}>
              {flow.sort === "amount" ? "Maiores" : "Mais recentes"}
            </Chip>
          </div>
          <div className="flex flex-wrap gap-2 p-1">
            <Chip active={flow.categoryId === "all"} onClick={() => setFlow({ categoryId: "all" })}>
              Todas
            </Chip>
            {categories.map((cat) => (
              <Chip key={cat.id} active={flow.categoryId === cat.id} onClick={() => setFlow({ categoryId: cat.id, type: cat.kind })}>
                {cat.name}
              </Chip>
            ))}
          </div>
          <select className={fieldClass} value={flow.accountId} onChange={(e) => setFlow({ accountId: e.target.value })}>
            <option value="all">Todas as contas</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </Collapse>

      {filtered.length === 0 ? (
        <Empty title="Nada por aqui" body="Troque o filtro ou lance um movimento novo." action={<Button onClick={() => ui.openTx()}>Novo lançamento</Button>} />
      ) : (
        <div ref={listRef} className="flex flex-col gap-4">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="mb-2 text-xs font-medium tracking-widest text-muted uppercase">
                {group.key === "maiores" ? "Maiores valores" : dayHeading(group.key, todayISO)}
              </h2>
              <Card className="divide-y divide-line overflow-hidden p-0">
                {group.items.map((tx) => {
                  const open = openId === tx.id;
                  const cat = categories.find((c) => c.id === tx.categoryId);
                  const from = accounts.find((a) => a.id === tx.accountId)?.name ?? "Conta";
                  const to = accounts.find((a) => a.id === tx.toAccountId)?.name;
                  return (
                    <div key={tx.id} data-flip={tx.id}>
                      <button type="button" className="press flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpenId(open ? null : tx.id)}>
                        <TxMark tx={tx} categories={categories} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm">{tx.note || cat?.name || TX_LABEL[tx.type]}</span>
                            {tx.date > todayISO ? <span className="shrink-0 text-xs text-muted">Previsto</span> : null}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {tx.type === "transfer" ? `${from} → ${to ?? ""}` : `${cat?.name ?? TX_LABEL[tx.type]} · ${from}`}
                            {tx.installment ? ` · ${tx.installment.index}/${tx.installment.count}` : ""}
                            {flow.sort === "amount" ? ` · ${shortDate(tx.date)}` : ""}
                          </span>
                        </span>
                        <Money
                          value={tx.type === "expense" ? -tx.amount : tx.amount}
                          intent={tx.type === "income" ? "income" : tx.type === "expense" ? "expense" : "neutral"}
                          className="text-sm"
                        />
                      </button>
                      <Collapse open={open}>
                          <div className="flex flex-wrap gap-2 px-4 pb-3">
                            <Button variant="ghost" className="h-10 px-3" onClick={() => ui.editTx(tx)}>
                              <PencilSimple className="size-4" weight="bold" /> Editar
                            </Button>
                            <Button
                              variant="ghost"
                              className="h-10 px-3"
                              onClick={() => {
                                addTx({ ...tx, id: uid("tx"), date: todayISO, installment: undefined });
                                toast.success("Lançado de novo");
                              }}
                            >
                              De novo
                            </Button>
                            {tx.recurring !== "none" ? (
                              <Button
                                variant="ghost"
                                className="h-10 px-3"
                                onClick={() => {
                                  const date = tx.recurring === "weekly" ? addDaysISO(tx.date, 7) : addMonthsISO(tx.date, 1);
                                  addTx({ ...tx, id: uid("tx"), date, installment: undefined });
                                  toast.success("Próximo lançado");
                                }}
                              >
                                Próximo
                              </Button>
                            ) : null}
                            {confirmId === tx.id ? (
                              <Button
                                variant="danger"
                                className="ack h-10 px-3"
                                onClick={() => {
                                  removeTx(tx.id);
                                  setConfirmId(null);
                                  toast.success("Lançamento excluído");
                                }}
                              >
                                Confirmar
                              </Button>
                            ) : (
                              <Button variant="danger" className="h-10 px-3" onClick={() => setConfirmId(tx.id)}>
                                <Trash className="size-4" weight="bold" /> Excluir
                              </Button>
                            )}
                          </div>
                      </Collapse>
                    </div>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function BudgetsView() {
  const { today, todayISO } = useClock();
  const [cursor, setCursor] = useState(monthKey(today));
  const categories = useFinance((s) => s.categories);
  const budgets = useFinance((s) => s.budgets);
  const txs = useFinance((s) => s.transactions);
  const ui = useUI();
  const rows = categories
    .filter((c) => c.kind === "expense")
    .map((cat) => {
      const budget = budgets.find((b) => b.categoryId === cat.id && b.month === cursor);
      const spent = spentInMonth(txs, cat.id, cursor, todayISO);
      return { cat, budget, ...spent };
    })
    .filter((row) => row.budget || row.realized > 0 || row.scheduled > 0)
    .sort((a, b) => {
      const ar = (a.realized + a.scheduled) / (a.budget?.limit || a.realized + a.scheduled || 1);
      const br = (b.realized + b.scheduled) / (b.budget?.limit || b.realized + b.scheduled || 1);
      return br - ar;
    });
  const shift = (delta: number) => {
    const [y, m] = cursor.split("-").map(Number);
    const d = new Date(y || 1970, (m || 1) - 1 + delta, 1);
    setCursor(monthKey(d));
  };

  return (
    <div className="rise flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Mês anterior" className="press grid size-11 place-items-center rounded-full bg-paper" onClick={() => shift(-1)}>
          <Chevron className="size-5" />
        </button>
        <p className="flex-1 text-center font-serif text-lg">{monthLabelFromKey(cursor)}</p>
        <button type="button" aria-label="Próximo mês" className="press grid size-11 place-items-center rounded-full bg-paper" onClick={() => shift(1)}>
          <Chevron dir="right" className="size-5" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          <span className="text-sage">Realizado</span> e <span className="text-fg">previsto</span>
        </p>
        <Button className="h-10 px-3" onClick={() => ui.openBudget(cursor)}>
          <Plus className="size-4" weight="bold" /> Teto
        </Button>
      </div>
      {rows.length === 0 ? (
        <Empty title="Sem teto neste mês" body="Diga quanto cada categoria pode gastar. A barra mostra o que já saiu e o que ainda está previsto." action={<Button onClick={() => ui.openBudget(cursor)}>Criar teto</Button>} />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((row) => {
            const limit = row.budget?.limit ?? 0;
            const used = row.realized + row.scheduled;
            const over = limit > 0 && used > limit;
            return (
              <button key={row.cat.id} type="button" className="press rounded-3xl bg-paper p-4 text-left ring-1 ring-inset ring-mist" onClick={() => ui.openBudget(cursor, row.cat.id)}>
                <div className="mb-2 flex items-center gap-3">
                  <span className={cn("grid size-11 place-items-center rounded-full", toneClass(row.cat.tone))}>
                    <Icon name={row.cat.icon} className="size-5" weight="bold" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{row.cat.name}</span>
                    <span className={cn("text-xs", over ? "text-clay" : "text-muted")}>
                      {limit > 0 ? (over ? `${brl(used - limit)} acima` : `faltam ${brl(limit - used)}`) : "Sem limite"}
                    </span>
                  </span>
                  <span className="text-right text-sm tabular-nums">
                    {brl(row.realized, { cents: false })}
                    <span className="block text-xs text-muted">{limit > 0 ? brl(limit, { cents: false }) : "—"}</span>
                  </span>
                </div>
                <Meter realized={row.realized} scheduled={row.scheduled} limit={limit} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function GoalsView() {
  const goals = useFinance((s) => s.goals);
  const removeContribution = useFinance((s) => s.removeContribution);
  const ui = useUI();
  const { todayISO } = useClock();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="rise flex flex-col gap-4">
      <div className="flex justify-end">
        <Button className="h-10 shrink-0 px-3" onClick={() => ui.openGoal()}>
          <Plus className="size-4" weight="bold" /> Meta
        </Button>
      </div>
      {goals.length === 0 ? (
        <Empty title="Nenhuma meta" body="Crie um alvo — reserva, viagem, curso — e vá marcando os aportes." action={<Button onClick={() => ui.openGoal()}>Criar meta</Button>} />
      ) : (
        goals.map((goal) => {
          const saved = goalSaved(goal);
          const pct = goal.target > 0 ? (saved / goal.target) * 100 : 0;
          const late = goal.deadline && goal.deadline < todayISO && saved < goal.target;
          const open = openId === goal.id;
          return (
            <Card key={goal.id} className={late ? "nudge" : undefined}>
              <div className="flex items-center gap-4">
                <div className="ring-pop grid size-16 place-items-center rounded-full" style={{ background: `conic-gradient(${toneStroke(goal.tone)} ${Math.min(100, pct)}%, var(--color-line) 0)` }}>
                  <div className="grid size-12 place-items-center rounded-full bg-surface leading-none">
                    <Icon name={goal.icon} className="size-5" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{goal.name}</p>
                  <p className="text-sm text-muted">
                    <Money value={saved} className="text-sm" /> de {brl(goal.target, { cents: false })}
                  </p>
                  <p className={cn("text-xs", late ? "text-clay" : "text-muted")}>
                    {Math.round(pct)}%{goal.deadline ? ` · até ${shortDate(goal.deadline)}` : ""}
                    {late ? " · o prazo passou" : ""}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button className="h-10 px-3" onClick={() => ui.openContribute(goal.id)}>
                  Aportar
                </Button>
                <Button variant="ghost" className="h-10 px-3" onClick={() => ui.openGoal(goal)}>
                  Editar
                </Button>
                <Button variant="quiet" className="h-10 px-3" onClick={() => setOpenId(open ? null : goal.id)}>
                  {open ? "Fechar" : "Aportes"}
                </Button>
              </div>
              <Collapse open={open}>
                <ul className="mt-3 divide-y divide-line">
                  {goal.contributions.length === 0 ? <li className="py-2 text-sm text-muted">Nenhum aporte ainda.</li> : null}
                  {goal.contributions
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((c) => (
                      <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                        <span className="w-14 text-xs text-muted">{shortDate(c.date)}</span>
                        <span className="min-w-0 flex-1 truncate text-muted">{c.note || "Aporte"}</span>
                        <span className="tabular-nums">{brl(c.amount)}</span>
                        <button type="button" aria-label="Remover aporte" className="grid size-11 place-items-center text-clay" onClick={() => removeContribution(goal.id, c.id)}>
                          <Trash className="size-4" weight="bold" />
                        </button>
                      </li>
                    ))}
                </ul>
              </Collapse>
            </Card>
          );
        })
      )}
    </div>
  );
}

export function AccountsView() {
  const accounts = useFinance((s) => s.accounts);
  const txs = useFinance((s) => s.transactions);
  const removeAccount = useFinance((s) => s.removeAccount);
  const ui = useUI();
  const { todayISO } = useClock();
  const map = balances(accounts, txs, todayISO);
  const [confirm, setConfirm] = useState<string | null>(null);

  return (
    <div className="rise flex flex-col gap-4">
      <div className="flex justify-end">
        <Button className="h-10 px-3" onClick={() => ui.openAccount()}>
          <Plus className="size-4" weight="bold" /> Conta
        </Button>
      </div>
      {accounts.map((account) => {
        const value = map.get(account.id) ?? 0;
        return (
          <Card key={account.id}>
            <div className="flex items-center gap-3">
              <span className={cn("grid size-11 place-items-center rounded-full", toneClass(account.tone))}>
                <Icon name={account.icon} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate">{account.name}</p>
                <p className="text-xs text-muted">{ACCOUNT_TYPE_LABEL[account.type]}</p>
              </div>
              <Money value={value} intent={value < 0 ? "expense" : "neutral"} display className="text-xl" />
            </div>
            {account.type === "credit" && value < 0 ? <p className="mt-2 text-xs text-clay">Fatura em aberto {brl(-value)}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="ghost" className="h-10 px-3" onClick={() => ui.openTx({ accountId: account.id, type: account.type === "credit" ? "expense" : "expense" })}>
                Lançar
              </Button>
              {account.type === "credit" && value < 0 ? (
                <Button variant="ghost" className="h-10 px-3" onClick={() => ui.openTx({ type: "transfer", accountId: accounts.find((a) => a.type === "checking")?.id })}>
                  Pagar fatura
                </Button>
              ) : null}
              <Button variant="ghost" className="h-10 px-3" onClick={() => ui.openAccount(account)}>
                Editar
              </Button>
              {confirm === account.id ? (
                <Button
                  variant="danger"
                  className="h-10 px-3"
                  onClick={() => {
                    const ok = removeAccount(account.id);
                    toast[ok ? "success" : "error"](ok ? "Conta removida" : "Conta com lançamentos ou é a última");
                    setConfirm(null);
                  }}
                >
                  Confirmar
                </Button>
              ) : (
                <Button variant="quiet" className="h-10 px-3" onClick={() => setConfirm(account.id)}>
                  Excluir
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

export function ReportsView() {
  const ledger = useFinance();
  const period = usePeriod();
  const [part, setPart] = useState<"mes" | "categorias" | "fecha">("mes");
  const closeMonth = useFinance((s) => s.closeMonth);
  const statements = useFinance((s) => s.statements);
  const grain = period.realized ? granularityFor(period.realized.start, period.realized.end) : "month";
  const points = seriesFor(ledger.transactions, period.realized, grain);
  const cats = [...byCategory(ledger.transactions, period.realized, "expense")].sort((a, b) => b[1] - a[1]);
  const top = cats.slice(0, 5);
  const rest = cats.slice(5).reduce((n, [, v]) => n + v, 0);
  const pie = top.map(([id, value]) => {
    const cat = ledger.categories.find((c) => c.id === id);
    return { name: cat?.name ?? "Classe", value, fill: toneStroke(cat?.tone ?? "mist") };
  });
  if (rest > 0) pie.push({ name: "Outras", value: rest, fill: "var(--color-faint)" });
  const flow = sumFlow(ledger.transactions, period.realized);
  const month = monthKeyFromISO(period.end);
  const rows = ledger.accounts.map((account) => ({
    account,
    month: accountMonth(account, ledger.transactions, month),
    statement: statements.find((st) => st.accountId === account.id && st.month === month),
  }));
  const closed = rows.length > 0 && rows.every((row) => row.statement && row.statement.balance === row.month.closing);
  const rate = flow.income > 0 ? Math.round((flow.net / flow.income) * 100) : null;

  return (
    <div className="rise flex flex-col gap-4">
      <div className="flex flex-wrap gap-2 p-1">
        {(
          [
            ["mes", "Mês"],
            ["categorias", "Categorias"],
            ["fecha", "Fechamento"],
          ] as const
        ).map(([id, label]) => (
          <Chip key={id} active={part === id} onClick={() => setPart(id)}>
            {label}
          </Chip>
        ))}
      </div>
      <PeriodBar />
      {part === "mes" ? (
        <>
          <Card>
            <Kicker>O mês em números</Kicker>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <p className="text-xs text-muted">Entrou</p>
                <Money value={flow.income} intent="income" className="text-sm" />
              </div>
              <div>
                <p className="text-xs text-muted">Saiu</p>
                <Money value={-flow.expense} intent="expense" className="text-sm" />
              </div>
              <div>
                <p className="text-xs text-muted">Sobra</p>
                <Money value={flow.net} intent={flow.net >= 0 ? "income" : "expense"} className="text-sm" />
              </div>
            </div>
            {rate !== null ? <p className="mt-3 text-sm text-muted">{rate}% do que entrou ficou.</p> : null}
          </Card>
          <Card>
            <Kicker>Entrou e saiu</Kicker>
            <div className="mt-3">
              <FlowChart data={points} />
            </div>
          </Card>
        </>
      ) : null}
      {part === "fecha" ? (
        <Card>
          <Kicker>Conciliação</Kicker>
          <p className="mt-1 text-sm text-muted">{monthLabelFromKey(month)}. O app trava o saldo de cada conta. Se um lançamento mudar, a diferença aparece.</p>
          <ul className="mt-4 flex flex-col gap-3">
            {rows.map(({ account, month: row, statement }) => {
              const gap = statement ? Math.round((row.closing - statement.balance) * 100) / 100 : null;
              const ok = gap === 0;
              return (
                <li key={account.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{account.name}</span>
                    <span className={cn("text-xs", ok ? "text-sage" : statement ? "text-clay" : "text-muted")}>
                      {statement ? (ok ? "Fecha com o extrato" : "O livro mudou depois") : "Ainda aberto"}
                      {row.duplicates > 0 ? ` · ${row.duplicates} repetido${row.duplicates > 1 ? "s" : ""}` : ""}
                    </span>
                  </span>
                  <span className="text-right">
                    <Money value={row.closing} className="text-sm" />
                    {gap !== null && !ok ? <span className="block text-xs text-clay">{gap > 0 ? "+" : ""}{brl(gap)}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <Button className="mt-4" onClick={() => { closeMonth(month); toast.success(closed ? "Mês conciliado de novo" : "Mês conciliado"); }}>
            {closed ? "Conciliado" : "Conciliar mês"}
          </Button>
        </Card>
      ) : null}
      {part === "categorias" ? (
        <Card>
          <Kicker>Para onde foi</Kicker>
          <SharePie data={pie} />
          <ul className="mt-2 space-y-2">
            {pie.map((row) => {
              const total = pie.reduce((n, item) => n + item.value, 0) || 1;
              return (
                <li key={row.name} className="flex items-center gap-3 text-sm">
                  <span className="size-2.5 rounded-full" style={{ background: row.fill }} />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="tabular-nums">{Math.round((row.value / total) * 100)}%</span>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

export function ClassesView() {
  const categories = useFinance((s) => s.categories);
  const removeCategory = useFinance((s) => s.removeCategory);
  const setFlow = useFinance((s) => s.setFlow);
  const setView = useFinance((s) => s.setView);
  const ui = useUI();
  const period = usePeriod();
  const txs = useFinance((s) => s.transactions);

  const block = (kind: "income" | "expense") => {
    const rows = categories
      .filter((c) => c.kind === kind)
      .map((cat) => {
        const total = txs
          .filter((t) => t.categoryId === cat.id && t.type === kind && period.realized && t.date >= period.realized.start && t.date <= period.realized.end)
          .reduce((n, t) => n + t.amount, 0);
        return { cat, total };
      })
      .sort((a, b) => b.total - a.total);
    const max = Math.max(...rows.map((r) => r.total), 1);
    return (
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-xl">{kind === "expense" ? "Saídas" : "Entradas"}</h2>
        {rows.map(({ cat, total }) => (
          <Card key={cat.id} className="flex items-center gap-3">
            <span className={cn("grid size-10 place-items-center rounded-full", toneClass(cat.tone))}>
              <Icon name={cat.icon} className="size-5" weight="fill" />
            </span>
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                setFlow({ categoryId: cat.id, type: kind, periodOnly: true, q: "", accountId: "all", sort: "recent" });
                setView("flow");
              }}
            >
              <span className="block truncate text-sm">{cat.name}</span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-bg">
                <span className={cn("block h-full rounded-full", kind === "income" ? "bg-sage" : "bg-clay")} style={{ width: `${(total / max) * 100}%` }} />
              </span>
            </button>
            <span className="text-sm tabular-nums">{brl(total, { cents: false })}</span>
            <button type="button" aria-label={`Editar ${cat.name}`} className="grid size-11 place-items-center text-muted" onClick={() => ui.openCategory(cat)}>
              <PencilSimple className="size-4" weight="bold" />
            </button>
            <button
              type="button"
              aria-label={`Excluir ${cat.name}`}
              className="grid size-11 place-items-center text-clay"
              onClick={() => {
                const ok = removeCategory(cat.id);
                toast[ok ? "success" : "error"](ok ? "Categoria removida" : "Categoria em uso");
              }}
            >
              <Trash className="size-4" weight="bold" />
            </button>
          </Card>
        ))}
      </section>
    );
  };

  return (
    <div className="rise flex flex-col gap-5">
      <PeriodBar />
      <div className="flex justify-end">
        <Button className="h-10 px-3" onClick={() => ui.openCategory()}>
          <Plus className="size-4" weight="bold" /> Classe
        </Button>
      </div>
      {block("expense")}
      {block("income")}
    </div>
  );
}

export function SettingsView() {
  const resetDemo = useFinance((s) => s.resetDemo);
  const clearAll = useFinance((s) => s.clearAll);
  const importLedger = useFinance((s) => s.importLedger);
  const { today } = useClock();
  const fileRef = useRef<HTMLInputElement>(null);
  const [arm, setArm] = useState<"clear" | "demo" | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<"export" | "import" | null>(null);

  const download = () => {
    setExporting(true);
    const s = useFinance.getState();
    const payload = {
      v: 1,
      accounts: s.accounts,
      categories: s.categories,
      transactions: s.transactions,
      budgets: s.budgets,
      goals: s.goals,
      statements: s.statements,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "minhas-financas.json";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Arquivo gerado");
    setExporting(false);
    setDone("export");
    window.setTimeout(() => setDone(null), 700);
  };

  return (
    <div className="rise flex flex-col gap-4">
      <Card>
        <h2 className="font-serif text-xl">Neste aparelho</h2>
        <p className="mt-2 text-sm text-muted">
          Minhas Finanças não envia os seus números para nenhum lugar. Exporte para guardar uma cópia ou levar para outro navegador.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button busy={exporting} onClick={download}>
            {done === "export" ? "Pronto" : "Exportar"}
          </Button>
          <Button variant="ghost" busy={importing} onClick={() => fileRef.current?.click()}>
            {done === "import" ? "Pronto" : "Importar"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setImporting(true);
              try {
                const data = JSON.parse(await file.text()) as unknown;
                const ok = importLedger(data);
                if (ok) {
                  toast.success("Dados importados");
                  setDone("import");
                  window.setTimeout(() => setDone(null), 700);
                } else toast.error("Arquivo não reconhecido");
              } catch {
                toast.error("Não foi possível ler o arquivo");
              } finally {
                setImporting(false);
              }
            }}
          />
        </div>
      </Card>
      <button type="button" className="hit flex w-full items-center gap-3 rounded-3xl bg-paper p-4 text-left ring-1 ring-inset ring-mist" onClick={() => useFinance.getState().setView("legal")}>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mist text-leaf">
          <ShieldCheck className="size-5" weight="bold" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Termos e direitos</span>
          <span className="block text-xs text-muted">Uso, privacidade, LGPD e autoria</span>
        </span>
        <Chevron dir="right" className="size-4 text-faint" />
      </button>
      <Card>
        <h2 className="font-serif text-xl">Recomeçar</h2>
        <p className="mt-2 text-sm text-muted">Restaurar o exemplo substitui o livro atual. Apagar zera os lançamentos, os limites e as metas.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {arm === "demo" ? (
            <Button
              onClick={() => {
                resetDemo(today);
                setArm(null);
                toast.success("Exemplo restaurado");
              }}
            >
              Confirmar exemplo
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setArm("demo")}>
              Restaurar exemplo
            </Button>
          )}
          {arm === "clear" ? (
            <Button
              variant="danger"
              onClick={() => {
                clearAll();
                setArm(null);
                toast.success("Livro apagado");
              }}
            >
              Confirmar exclusão
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setArm("clear")}>
              Apagar tudo
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

export function MoreView() {
  const setView = useFinance((s) => s.setView);
  const items = [
    { id: "accounts" as const, title: "Contas", detail: "Banco, cartão e carteira", icon: Bank },
    { id: "reports" as const, title: "Relatórios", detail: "Números do mês e conciliação das contas", icon: ChartLine },
    { id: "classes" as const, title: "Categorias", detail: "Os nomes das entradas e das saídas", icon: Tag },
    { id: "settings" as const, title: "Ajustes", detail: "Exportar, importar ou recomeçar", icon: Gear },
  ];
  return (
    <div className="rise overflow-hidden rounded-3xl bg-paper ring-1 ring-inset ring-mist">
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          className={cn("press flex min-h-14 w-full items-center gap-3 px-4 py-3.5 text-left", index > 0 && "border-t border-line")}
          onClick={() => setView(item.id)}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-raised leading-none text-fg">
            <item.icon className="size-5" weight="bold" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base">{item.title}</span>
            <span className="block text-sm text-muted">{item.detail}</span>
          </span>
          <Chevron dir="right" className="size-4 text-faint" />
        </button>
      ))}
    </div>
  );
}

const LEGAL = {
  termos: {
    title: "Termos de uso",
    blocks: [
      { type: "p" as const, text: "O presente aplicativo consiste em um livro-caixa pessoal. O uso implica a aceitação destes termos, da política de privacidade e das disposições de direitos autorais." },
      { type: "p" as const, text: "Não há criação de conta nem início de sessão. Os lançamentos permanecem neste aparelho, no armazenamento do navegador. O titular responde pelo aparelho e pelo conteúdo inserido no livro." },
      { type: "p" as const, text: "O texto e os valores lançados permanecem de titularidade do usuário. O aplicativo os armazena exclusivamente para exibir o livro neste aparelho." },
      { type: "p" as const, text: "É vedado o uso para conteúdo ilícito ou prejuízo a outra pessoa." },
      { type: "p" as const, text: "O aplicativo soma o que foi lançado. Não constitui conselho financeiro, bancário ou contábil. Não há conexão com instituição financeira. A conciliação compara apenas os saldos do próprio livro." },
      { type: "p" as const, text: "O titular dos direitos do aplicativo pode encerrar o oferecimento do site. Os dados locais permanecem no aparelho até que o usuário os apague. Dúvida ou erro devem ser enviados por e-mail." },
    ],
  },
  privacidade: {
    title: "Política de privacidade",
    blocks: [
      { type: "p" as const, text: "O controlador, na medida em que algum dado seja tratado, é Gabriel Teramae Chan. Esta política rege o livro-caixa deste aplicativo, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018)." },
      { type: "p" as const, text: "Na hipótese de distribuição pela Apple App Store, o tratamento também observa a diretriz 5.1 (Privacy) das App Store Review Guidelines. Em especial: esta política identifica quais dados são tratados, por qual meio e para qual finalidade, e permanece acessível no próprio aplicativo (item 5.1.1, i); o uso e o compartilhamento limitam-se ao que esta política declara (item 5.1.2); não há rastreamento entre aplicativos ou sites de terceiros, de modo que não se aplica o quadro App Tracking Transparency; não há criação de conta, de modo que não se exige exclusão de conta nos termos da diretriz 5.1.1 (v). A exclusão do livro é feita em Ajustes, em Apagar tudo, ou pela limpeza dos dados do site no navegador." },
      { type: "p" as const, text: "Na hipótese de distribuição pela Google Play, o tratamento observa a seção de dados do usuário da política da Play: os lançamentos não são vendidos, não são usados para publicidade e podem ser exportados ou excluídos no próprio aplicativo." },
      { type: "p" as const, text: "Categorias tratadas, no vocabulário dos rótulos de privacidade, nenhuma utilizada para rastreamento:" },
      { type: "li" as const, text: "Conteúdo do usuário: contas, lançamentos, categorias, orçamentos, metas e conciliação, gravados apenas neste aparelho." },
      { type: "li" as const, text: "Não são coletados nome, e-mail, documento, senha, contato, localização, fotos ou identificador de publicidade." },
      { type: "li" as const, text: "O cumprimento na tela inicial é texto fixo da interface, não um cadastro." },
      { type: "p" as const, text: "Direitos do titular, nos arts. 18 e 20 da LGPD, exercidos no próprio aplicativo:" },
      { type: "li" as const, text: "Acesso: os dados aparecem nas telas do livro." },
      { type: "li" as const, text: "Correção: edição de lançamentos, contas, categorias e metas." },
      { type: "li" as const, text: "Portabilidade: exportação do JSON em Ajustes." },
      { type: "li" as const, text: "Eliminação: Apagar tudo, ou limpeza dos dados do site no navegador. A exclusão é local e irreversível neste aparelho." },
      { type: "li" as const, text: "Informação sobre compartilhamento: o livro não é compartilhado com terceiros." },
      { type: "p" as const, text: "A fonte Inter é pedida aos servidores do Google Fonts apenas para desenhar o texto. Esse pedido não inclui os valores financeiros. O nome e o logotipo Google pertencem à Google e não integram esta marca." },
      { type: "p" as const, text: "Se a página estiver hospedada fora do Brasil, a transferência internacional limita-se à entrega do aplicativo e observa o art. 33 da LGPD. Os lançamentos não são enviados a esse servidor. Não há venda de dados nem compartilhamento para publicidade. O aplicativo não conserva registro de conexão. As medidas do art. 46 consistem em manter o livro no aparelho do titular, sem conta remota e sem transmissão desses dados." },
    ],
  },
  direitos: {
    title: "Direitos autorais",
    blocks: [
      { type: "p" as const, text: "O aplicativo, os textos de interface e o ícone são de titularidade de Gabriel Teramae Chan. © 2026. Todos os direitos reservados. É vedada a cópia, a revenda ou a publicação, total ou parcial, sem autorização." },
      { type: "p" as const, text: "O conteúdo redigido nos lançamentos permanece do usuário. O registro de um lançamento não transfere a titularidade desse texto ao autor do aplicativo." },
      { type: "p" as const, text: "Bibliotecas de código aberto conservam a licença de seus respectivos autores." },
    ],
  },
} as const;

export function LegalView() {
  const [part, setPart] = useState<keyof typeof LEGAL>("termos");
  const section = LEGAL[part];
  return (
    <div className="rise">
      <p className="text-sm text-muted">Atualizado em 25 de novembro de 2026.</p>
      <div className="mt-4 flex flex-wrap gap-2 p-1">
        <Chip active={part === "termos"} onClick={() => setPart("termos")}>
          Termos de uso
        </Chip>
        <Chip active={part === "privacidade"} onClick={() => setPart("privacidade")}>
          Privacidade
        </Chip>
        <Chip active={part === "direitos"} onClick={() => setPart("direitos")}>
          Direitos
        </Chip>
      </div>
      <article className="mt-8">
        <h2 className="text-xl font-semibold tracking-tight">{section.title}</h2>
        <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-ink/80">
          {section.blocks.map((block) =>
            block.type === "li" ? (
              <p key={block.text} className="pl-4">
                • {block.text}
              </p>
            ) : (
              <p key={block.text}>{block.text}</p>
            ),
          )}
        </div>
      </article>
      <p className="mt-8 text-sm leading-relaxed">
        Contato:{" "}
        <a className="text-leaf underline" href="mailto:gabrielhaogoldie@gmail.com">
          gabrielhaogoldie@gmail.com
        </a>
      </p>
      <p className="mt-6 text-sm text-muted">© 2026 Gabriel Teramae Chan. Todos os direitos reservados.</p>
    </div>
  );
}
