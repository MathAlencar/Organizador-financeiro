import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { CATEGORY_PRESETS, METHOD_PRESETS, PEOPLE_PRESETS, RECURRING_PRESETS } from "./defaults";
import { cycleBounds, dateInCycle } from "./cycle";
import { asNumber } from "./money";
import { supabase } from "./supabase";
import type { BankDraft } from "./banks/csv";
import type { NubankFix } from "./banks/nubank";
import type { Category, Method, Person, Recurring, Status, Tx, TxInput, Vault, VaultDeposit } from "./types";

type DbError = { message: string; code?: string } | null;

function human(error: DbError) {
  if (!error) return null;
  if (error.code === "23505") return "Já existe um cadastro com esse nome.";
  return error.message;
}

function mapPerson(row: Person): Person {
  return row;
}

function mapCategory(row: Category): Category {
  return row;
}

function mapMethod(row: Method): Method {
  return row;
}

function mapRecurring(row: Recurring): Recurring {
  return { ...row, amount: asNumber(row.amount) };
}

function mapTx(row: Tx): Tx {
  return { ...row, amount: asNumber(row.amount), notes: row.notes ?? "" };
}

function mapVault(row: Vault): Vault {
  return { ...row, target_amount: asNumber(row.target_amount), due_year: Number(row.due_year), due_month: Number(row.due_month) };
}

function mapDeposit(row: VaultDeposit): VaultDeposit {
  return { ...row, year: Number(row.year), month: Number(row.month), amount: asNumber(row.amount) };
}

type FinanceValue = {
  email: string;
  loading: boolean;
  error: string | null;
  people: Person[];
  categories: Category[];
  methods: Method[];
  transactions: Tx[];
  recurring: Recurring[];
  vaults: Vault[];
  vaultDeposits: VaultDeposit[];
  closingDay: number | null;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
  saveTransaction: (input: TxInput, id?: string) => Promise<string | null>;
  deleteTransaction: (id: string) => Promise<string | null>;
  setStatus: (id: string, status: Status) => Promise<void>;
  setReimbursed: (tx: Tx, reimbursed: boolean) => Promise<void>;
  importBankDrafts: (drafts: BankDraft[], fix: NubankFix) => Promise<string | null>;
  setCategory: (id: string, categoryId: string | null) => Promise<void>;
  savePerson: (input: { id?: string; name: string; color: string }) => Promise<string | null>;
  deletePerson: (id: string) => Promise<string | null>;
  saveCategory: (input: { id?: string; name: string; group_name: string; color: string }) => Promise<string | null>;
  setCategoryArchived: (id: string, archived: boolean) => Promise<string | null>;
  saveMethod: (input: { id?: string; name: string }) => Promise<string | null>;
  deleteMethod: (id: string) => Promise<string | null>;
  saveRecurring: (input: Omit<Recurring, "id"> & { id?: string }) => Promise<string | null>;
  deleteRecurring: (id: string) => Promise<string | null>;
  generateRecurring: (year: number, month: number) => Promise<string | null>;
  setClosingDay: (day: number | null) => Promise<void>;
  saveVault: (input: { name: string; target_amount: number; due_year: number; due_month: number }) => Promise<string | null>;
  deleteVault: (id: string) => Promise<string | null>;
  saveVaultDeposit: (vaultId: string, year: number, month: number, amount: number | null) => Promise<string | null>;
};

const FinanceContext = createContext<FinanceValue | null>(null);

export function useFinance() {
  const value = useContext(FinanceContext);
  if (!value) throw new Error("useFinance fora do provedor");
  return value;
}

async function seedDefaults(userId: string) {
  const [people, categories, methods, recurring] = await Promise.all([
    supabase.from("fin_people").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("fin_categories").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("fin_payment_methods").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("fin_recurring").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  const firstError = people.error || categories.error || methods.error || recurring.error;
  if (firstError) return firstError;

  if (!people.count) {
    const { error } = await supabase.from("fin_people").upsert(
      PEOPLE_PRESETS.map((person) => ({ ...person, user_id: userId })),
      { onConflict: "user_id,name", ignoreDuplicates: true },
    );
    if (error) return error;
  }
  if (!categories.count) {
    const { error } = await supabase.from("fin_categories").upsert(
      CATEGORY_PRESETS.map((category) => ({ ...category, user_id: userId, archived: false })),
      { onConflict: "user_id,name", ignoreDuplicates: true },
    );
    if (error) return error;
  }
  if (!methods.count) {
    const { error } = await supabase.from("fin_payment_methods").upsert(
      METHOD_PRESETS.map((method) => ({ ...method, user_id: userId })),
      { onConflict: "user_id,name", ignoreDuplicates: true },
    );
    if (error) return error;
  }
  if (!recurring.count) {
    const [{ data: peopleRows }, { data: categoryRows }, { data: methodRows }] = await Promise.all([
      supabase.from("fin_people").select("id,name").eq("user_id", userId),
      supabase.from("fin_categories").select("id,name").eq("user_id", userId),
      supabase.from("fin_payment_methods").select("id,name").eq("user_id", userId),
    ]);
    const personId = new Map((peopleRows ?? []).map((row) => [row.name, row.id]));
    const categoryId = new Map((categoryRows ?? []).map((row) => [row.name, row.id]));
    const methodId = new Map((methodRows ?? []).map((row) => [row.name, row.id]));
    const { error } = await supabase.from("fin_recurring").upsert(
      RECURRING_PRESETS.map((item) => ({
        user_id: userId,
        description: item.description,
        amount: item.amount,
        kind: item.kind,
        category_id: categoryId.get(item.category) ?? null,
        person_id: personId.get(item.person) ?? null,
        payment_method_id: methodId.get(item.method) ?? null,
        day_of_month: item.day_of_month,
        active: true,
      })),
      { onConflict: "user_id,description", ignoreDuplicates: true },
    );
    if (error) return error;
  }
  return null;
}

export function FinanceProvider({ session, children }: { session: Session; children: ReactNode }) {
  const userId = session.user.id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [methods, setMethods] = useState<Method[]>([]);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [recurring, setRecurring] = useState<Recurring[]>([]);
  const [closingDay, setClosingDayState] = useState<number | null>(null);
  const [vaults, setVaults] = useState<Vault[]>([]);
  const [vaultDeposits, setVaultDeposits] = useState<VaultDeposit[]>([]);

  const reload = useCallback(async () => {
    const seedError = await seedDefaults(userId);
    if (seedError) {
      setError(human(seedError));
      setLoading(false);
      return;
    }
    const [peopleRes, categoryRes, methodRes, txRes, recurringRes, settingsRes, vaultRes, depositRes] = await Promise.all([
      supabase.from("fin_people").select("id,name,is_self,color,sort_order").eq("user_id", userId).order("sort_order"),
      supabase.from("fin_categories").select("id,name,group_name,color,archived,sort_order").eq("user_id", userId).order("sort_order"),
      supabase.from("fin_payment_methods").select("id,name,sort_order").eq("user_id", userId).order("sort_order"),
      supabase.from("fin_transactions").select("id,occurred_on,description,amount,kind,category_id,person_id,payment_method_id,status,reimbursed,notes,recurring_id,source,external_key").eq("user_id", userId).order("occurred_on", { ascending: false }).limit(5000),
      supabase.from("fin_recurring").select("id,description,amount,kind,category_id,person_id,payment_method_id,day_of_month,active").eq("user_id", userId).order("day_of_month"),
      supabase.from("fin_settings").select("closing_day").eq("user_id", userId).maybeSingle(),
      supabase.from("fin_vaults").select("id,name,target_amount,due_year,due_month,color").eq("user_id", userId).order("due_year").order("due_month"),
      supabase.from("fin_vault_deposits").select("id,vault_id,year,month,amount").eq("user_id", userId),
    ]);
    const loadError = peopleRes.error || categoryRes.error || methodRes.error || txRes.error || recurringRes.error || settingsRes.error || vaultRes.error || depositRes.error;
    if (loadError) {
      setError(human(loadError));
      setLoading(false);
      return;
    }
    setPeople((peopleRes.data ?? []).map(mapPerson));
    setCategories((categoryRes.data ?? []).map(mapCategory));
    setMethods((methodRes.data ?? []).map(mapMethod));
    setTransactions((txRes.data ?? []).map(mapTx));
    setRecurring((recurringRes.data ?? []).map(mapRecurring));
    setClosingDayState(settingsRes.data?.closing_day ?? null);
    setVaults((vaultRes.data ?? []).map(mapVault));
    setVaultDeposits((depositRes.data ?? []).map(mapDeposit));
    setError(null);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveTransaction = useCallback(async (input: TxInput, id?: string) => {
    const payload = { ...input, user_id: userId, notes: input.notes ?? "" };
    const query = id
      ? supabase.from("fin_transactions").update(payload).eq("id", id).eq("user_id", userId)
      : supabase.from("fin_transactions").insert(payload);
    const { error: saveError } = await query;
    if (saveError) return human(saveError);
    await reload();
    return null;
  }, [reload, userId]);

  const deleteTransaction = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from("fin_transactions").delete().eq("id", id).eq("user_id", userId);
    if (deleteError) return human(deleteError);
    await reload();
    return null;
  }, [reload, userId]);

  const setStatus = useCallback(async (id: string, status: Status) => {
    setTransactions((current) => current.map((tx) => (tx.id === id ? { ...tx, status } : tx)));
    const { error: updateError } = await supabase.from("fin_transactions").update({ status }).eq("id", id).eq("user_id", userId);
    if (updateError) {
      setError(human(updateError));
      await reload();
    }
  }, [reload, userId]);

  const setReimbursed = useCallback(async (tx: Tx, reimbursed: boolean) => {
    setTransactions((current) => current.map((item) => (item.id === tx.id ? { ...item, reimbursed } : item)));
    const { error: updateError } = await supabase.from("fin_transactions").update({ reimbursed }).eq("id", tx.id).eq("user_id", userId);
    if (updateError) {
      setError(human(updateError));
      await reload();
    }
  }, [reload, userId]);

  const setCategory = useCallback(async (id: string, categoryId: string | null) => {
    setTransactions((current) => current.map((tx) => (tx.id === id ? { ...tx, category_id: categoryId } : tx)));
    const { error: updateError } = await supabase.from("fin_transactions").update({ category_id: categoryId }).eq("id", id).eq("user_id", userId);
    if (updateError) {
      setError(human(updateError));
      await reload();
    }
  }, [reload, userId]);

  const importBankDrafts = useCallback(async (drafts: BankDraft[], fix: NubankFix) => {
    for (const update of fix.updates) {
      const patch: { description: string; category_id?: string | null; person_id?: string | null } = { description: update.description };
      if ("categoryId" in update) patch.category_id = update.categoryId;
      if ("personId" in update) patch.person_id = update.personId;
      const { error: updateError } = await supabase.from("fin_transactions").update(patch).eq("id", update.id).eq("user_id", userId);
      if (updateError) return human(updateError);
    }
    if (fix.deleteIds.length > 0) {
      const { error: deleteError } = await supabase.from("fin_transactions").delete().in("id", fix.deleteIds).eq("user_id", userId);
      if (deleteError) return human(deleteError);
    }
    if (drafts.length === 0) {
      if (fix.updates.length > 0 || fix.deleteIds.length > 0) await reload();
      return null;
    }
    const credit = methods.find((method) => method.name === "Crédito") ?? methods[0];
    const payload = drafts.map((draft) => ({
      user_id: userId,
      occurred_on: draft.occurredOn,
      description: draft.description,
      amount: draft.amount,
      kind: draft.kind,
      category_id: draft.categoryId || null,
      person_id: draft.personId || null,
      payment_method_id: credit?.id ?? null,
      status: "pending" as const,
      reimbursed: false,
      notes: "",
      source: "nubank",
      external_key: draft.externalKey,
    }));
    const { error: insertError } = await supabase.from("fin_transactions").insert(payload);
    if (insertError) {
      if (insertError.code === "23505") return "Uma dessas linhas já foi importada. Atualize a página e envie o arquivo de novo.";
      return human(insertError);
    }
    await reload();
    return null;
  }, [methods, reload, userId]);

  const savePerson = useCallback(async (input: { id?: string; name: string; color: string }) => {
    const name = input.name.trim();
    const query = input.id
      ? supabase.from("fin_people").update({ name, color: input.color }).eq("id", input.id).eq("user_id", userId)
      : supabase.from("fin_people").insert({ user_id: userId, name, color: input.color, is_self: false, sort_order: people.length });
    const { error: saveError } = await query;
    if (saveError) return human(saveError);
    await reload();
    return null;
  }, [people.length, reload, userId]);

  const deletePerson = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from("fin_people").delete().eq("id", id).eq("user_id", userId);
    if (deleteError) return human(deleteError);
    await reload();
    return null;
  }, [reload, userId]);

  const saveCategory = useCallback(async (input: { id?: string; name: string; group_name: string; color: string }) => {
    const name = input.name.trim();
    const group_name = input.group_name.trim() || "Outros";
    const query = input.id
      ? supabase.from("fin_categories").update({ name, group_name, color: input.color }).eq("id", input.id).eq("user_id", userId)
      : supabase.from("fin_categories").insert({ user_id: userId, name, group_name, color: input.color, archived: false, sort_order: categories.length + 20 });
    const { error: saveError } = await query;
    if (saveError) return human(saveError);
    await reload();
    return null;
  }, [categories.length, reload, userId]);

  const setCategoryArchived = useCallback(async (id: string, archived: boolean) => {
    const { error: updateError } = await supabase.from("fin_categories").update({ archived }).eq("id", id).eq("user_id", userId);
    if (updateError) return human(updateError);
    await reload();
    return null;
  }, [reload, userId]);

  const saveMethod = useCallback(async (input: { id?: string; name: string }) => {
    const name = input.name.trim();
    const query = input.id
      ? supabase.from("fin_payment_methods").update({ name }).eq("id", input.id).eq("user_id", userId)
      : supabase.from("fin_payment_methods").insert({ user_id: userId, name, sort_order: methods.length });
    const { error: saveError } = await query;
    if (saveError) return human(saveError);
    await reload();
    return null;
  }, [methods.length, reload, userId]);

  const deleteMethod = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from("fin_payment_methods").delete().eq("id", id).eq("user_id", userId);
    if (deleteError) return human(deleteError);
    await reload();
    return null;
  }, [reload, userId]);

  const saveRecurring = useCallback(async (input: Omit<Recurring, "id"> & { id?: string }) => {
    const payload = {
      user_id: userId,
      description: input.description.trim(),
      amount: input.amount,
      kind: input.kind,
      category_id: input.category_id,
      person_id: input.person_id,
      payment_method_id: input.payment_method_id,
      day_of_month: input.day_of_month,
      active: input.active,
    };
    const query = input.id
      ? supabase.from("fin_recurring").update(payload).eq("id", input.id).eq("user_id", userId)
      : supabase.from("fin_recurring").insert(payload);
    const { error: saveError } = await query;
    if (saveError) return human(saveError);
    await reload();
    return null;
  }, [reload, userId]);

  const deleteRecurring = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from("fin_recurring").delete().eq("id", id).eq("user_id", userId);
    if (deleteError) return human(deleteError);
    await reload();
    return null;
  }, [reload, userId]);

  const setClosingDay = useCallback(async (day: number | null) => {
    setClosingDayState(day);
    const { error: saveError } = await supabase.from("fin_settings").upsert(
      { user_id: userId, closing_day: day },
      { onConflict: "user_id" },
    );
    if (saveError) {
      setError(human(saveError));
      await reload();
    }
  }, [reload, userId]);

  const generateRecurring = useCallback(async (year: number, month: number) => {
    const { start, end } = cycleBounds(year, month, closingDay);
    const already = new Set(
      transactions
        .filter((tx) => tx.recurring_id && tx.occurred_on >= start && tx.occurred_on < end)
        .map((tx) => tx.recurring_id),
    );
    const payload = recurring
      .filter((item) => item.active && !already.has(item.id))
      .flatMap((item) => {
        const occurredOn = dateInCycle(item.day_of_month, start, end);
        if (!occurredOn) return [];
        return [{
          user_id: userId,
          occurred_on: occurredOn,
          description: item.description,
          amount: item.amount,
          kind: item.kind,
          category_id: item.category_id,
          person_id: item.person_id,
          payment_method_id: item.payment_method_id,
          status: "pending" as const,
          reimbursed: false,
          notes: "",
          recurring_id: item.id,
        }];
      });
    if (payload.length === 0) return "As contas fixas deste período já foram lançadas.";
    const { error: insertError } = await supabase.from("fin_transactions").insert(payload);
    if (insertError) return human(insertError);
    await reload();
    return null;
  }, [closingDay, recurring, reload, transactions, userId]);

  const saveVault = useCallback(async (input: { name: string; target_amount: number; due_year: number; due_month: number }) => {
    const colors = ["#1f6b4a", "#2458a6", "#8a5a12", "#9c3b32", "#5b4b8a"];
    const { error: saveError } = await supabase.from("fin_vaults").insert({
      user_id: userId,
      name: input.name.trim(),
      target_amount: input.target_amount,
      due_year: input.due_year,
      due_month: input.due_month,
      color: colors[vaults.length % colors.length],
    });
    if (saveError) return human(saveError);
    await reload();
    return null;
  }, [reload, userId, vaults.length]);

  const deleteVault = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from("fin_vaults").delete().eq("id", id).eq("user_id", userId);
    if (deleteError) return human(deleteError);
    await reload();
    return null;
  }, [reload, userId]);

  const saveVaultDeposit = useCallback(async (vaultId: string, year: number, month: number, amount: number | null) => {
    if (amount == null || amount <= 0) {
      const { error: deleteError } = await supabase.from("fin_vault_deposits").delete().eq("vault_id", vaultId).eq("year", year).eq("month", month).eq("user_id", userId);
      if (deleteError) return human(deleteError);
    } else {
      const { error: saveError } = await supabase.from("fin_vault_deposits").upsert(
        { user_id: userId, vault_id: vaultId, year, month, amount },
        { onConflict: "vault_id,year,month" },
      );
      if (saveError) return human(saveError);
    }
    await reload();
    return null;
  }, [reload, userId]);

  const value = useMemo<FinanceValue>(() => ({
    email: session.user.email ?? "",
    loading,
    error,
    people,
    categories,
    methods,
    transactions,
    recurring,
    vaults,
    vaultDeposits,
    closingDay,
    reload,
    signOut: async () => {
      await supabase.auth.signOut();
    },
    saveTransaction,
    deleteTransaction,
    setStatus,
    setReimbursed,
    importBankDrafts,
    setCategory,
    savePerson,
    deletePerson,
    saveCategory,
    setCategoryArchived,
    saveMethod,
    deleteMethod,
    saveRecurring,
    deleteRecurring,
    generateRecurring,
    setClosingDay,
    saveVault,
    deleteVault,
    saveVaultDeposit,
  }), [
    session.user.email, loading, error, people, categories, methods, transactions, recurring, vaults, vaultDeposits, closingDay, reload,
    saveTransaction, deleteTransaction, setStatus, setReimbursed, importBankDrafts, setCategory, savePerson, deletePerson,
    saveCategory, setCategoryArchived, saveMethod, deleteMethod, saveRecurring, deleteRecurring, generateRecurring, setClosingDay,
    saveVault, deleteVault, saveVaultDeposit,
  ]);

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}
