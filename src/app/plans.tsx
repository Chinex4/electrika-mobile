import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SelectField } from '@/components/SelectField';
import { Banner, Between, Button, Card, Check, Choices, ErrorText, Failed, Field, Icon, icons, Loading, Pill, Screen, Segmented, Sheet, Small, Title } from '@/components/ui';
import { useT } from '@/i18n';
import { clearError, rules, useValidate } from '@/lib/validate';
import { notify } from '@/lib/toast';
import { useConfig } from '@/lib/config';
import { naira } from '@/lib/format';
import { fieldErrors, useAction, useAppSelector, useResource } from '@/store/hooks';
import { selectUser } from '@/store/selectors';
import type { ApiFailure, Choice } from '@/types/api';
import { useColors } from '@/theme';

type Plan = {
  code: string;
  name: string;
  category: string;
  price: string | null;
  billing: string;
  per: 'year' | 'month' | 'quarter';
  response_hours: number | null;
  visits_label: string;
  suitable_for: string;
  labour_discount: number;
  features: string[];
  is_custom: boolean;
};
type Category = { key: string; label: string; plans: Plan[] };
type Plans = { categories: Category[]; extra_charges: string[] };
type FormChoices = { categories: Choice[] };
type Booking = { plan: Plan | null; category: string };

const SHOWN = 5;

/** The care plans in four categories (1 Dec 2026), and asking to join one. */
export default function PlansScreen() {
  const t = useT();
  const q = useResource<Plans>('/plans/', { auth: false });
  const [tab, setTab] = useState<string>('RESIDENTIAL');
  const [booking, setBooking] = useState<Booking | null>(null);
  const current = q.data?.categories.find((c) => c.key === tab) ?? q.data?.categories[0];

  return (
    <Screen
      refreshing={q.isRefetching}
      onRefresh={q.refetch}
      footer={<Button title={t('plans.notSure')} variant="secondary" icon={icons.phone} onPress={() => setBooking({ plan: null, category: current?.key ?? 'RESIDENTIAL' })} />}>
      <Stack.Screen options={{ title: '' }} />
      <Title sub={t('plans.sub2')}>{t('plans.title')}</Title>
      {q.isLoading ? <Loading rows={3} /> : null}
      {q.error && !q.data ? <Failed error={q.error} onRetry={q.refetch} /> : null}
      {q.data ? (
        <Segmented value={current?.key ?? tab} onChange={setTab} options={q.data.categories.map((c) => ({ key: c.key, label: t(`plans.cat.${c.key}`) }))} />
      ) : null}
      {current ? <Small>{t(`plans.catSub.${current.key}`)}</Small> : null}
      {current?.plans.map((p, i) => (
        <PlanCard key={p.code} plan={p} featured={i === 1} onChoose={() => setBooking({ plan: p, category: p.category })} />
      ))}
      {q.data?.extra_charges.length ? (
        <Card>
          <Text className="text-[15px] font-bold text-navy">{t('plans.extraTitle')}</Text>
          {q.data.extra_charges.map((line) => (
            <Text key={line} className="text-[13px] leading-5 text-ink">{`•  ${line}`}</Text>
          ))}
        </Card>
      ) : null}
      <Banner tone="info">{t('plans.how2')}</Banner>
      <PlanRequest booking={booking} onClose={() => setBooking(null)} />
    </Screen>
  );
}

function PlanCard({ plan: p, featured, onChoose }: { plan: Plan; featured: boolean; onChoose: () => void }) {
  const colors = useColors();
  const t = useT();
  const [all, setAll] = useState(false);
  const features = all ? p.features : p.features.slice(0, SHOWN);
  return (
    <Card tone={featured ? 'brand' : undefined}>
      <Between>
        <Text className="flex-1 text-[20px] font-bold text-navy">{p.name}</Text>
        {featured ? <Pill label={t('plans.popular')} tone="brand" /> : null}
      </Between>
      {p.suitable_for ? <Small>{p.suitable_for}</Small> : null}
      {p.price ? (
        <Text className="text-[24px] font-extrabold text-accent">
          {naira(p.price)}
          <Text className="text-sm font-medium text-muted"> {t(`plans.per.${p.per}`)}</Text>
        </Text>
      ) : (
        <Text className="text-[20px] font-extrabold text-accent">{t('plans.onRequest')}</Text>
      )}
      <View className="flex-row flex-wrap gap-1.5">
        {p.response_hours ? <Pill label={t('plans.responseShort', { h: p.response_hours })} tone="brand" /> : null}
        {p.visits_label ? <Pill label={t('plans.visitsShort', { v: p.visits_label })} tone="brand" /> : null}
        {p.labour_discount ? <Pill label={t('plans.labour', { n: p.labour_discount })} tone="leaf" /> : null}
      </View>
      {features.map((line) => (
        <View key={line} className="flex-row items-start gap-2">
          <Icon name={icons.check} size={16} color={colors.leaf} />
          <Text className="flex-1 text-[14px] leading-5 text-ink">{line}</Text>
        </View>
      ))}
      {p.features.length > SHOWN ? (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button">
          <Text className="text-[13px] font-semibold text-accent">{all ? t('plans.fewer') : t('plans.allFeatures', { n: p.features.length })}</Text>
        </Pressable>
      ) : null}
      <Button title={p.is_custom ? t('plans.customQuote') : t('plans.choose', { plan: p.name })} variant={featured ? 'primary' : 'secondary'} size="sm" onPress={onChoose} />
    </Card>
  );
}

function PlanRequest({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  const t = useT();
  const check = useValidate();
  const user = useAppSelector(selectUser);
  const config = useConfig();
  const choices = useResource<FormChoices>(booking && !booking.plan ? '/enquiries/choices/' : null, { auth: false });
  const { run, busy } = useAction();
  const [form, setForm] = useState({ name: user?.name ?? '', contact_name: '', phone: user?.phone_number ?? '', email: user?.email ?? '', address: '', area: '', covered: '' });
  const [category, setCategory] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    clearError(setErrors, k);
  };
  const plan = booking?.plan ?? null;
  const chosenCategory = plan?.category ?? category ?? booking?.category ?? '';
  const subtitle = useMemo(
    () => (plan ? `${plan.name} · ${plan.price ? `${naira(plan.price)} ${t(`plans.per.${plan.per}`)}` : t('plans.onRequest')}` : t('plans.bookSub2')),
    [plan, t],
  );

  async function send() {
    setErrors({});
    const found = check(form, { name: [rules.required], phone: [rules.required, rules.phone], email: [rules.email], address: [rules.required], covered: [rules.required] });
    setErrors(found);
    if (Object.keys(found).length) return notify.error(t('v.fixFields'));
    try {
      const res = await run<{ detail: string; reference: string }>('/plans/request/', {
        body: { ...form, plan: plan?.code ?? 'UNSURE', category: chosenCategory, consent: consent ? 'on' : '' },
        auth: !!user,
        toastError: false,
        success: false,
      });
      notify.success(`${res.detail} ${t('plans.reference', { ref: res.reference })}`);
      setCategory(null);
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      notify.error(Object.keys(fieldErrors(e)).length ? t('v.fixFields') : (e as ApiFailure).message);
    }
  }

  return (
    <Sheet open={!!booking} onClose={onClose} title={t('plans.join')} sub={subtitle} footer={<Button title={t('plans.send')} busy={busy} onPress={send} />}>
      {!plan && choices.data ? (
        <Choices label={t('plans.who')} options={choices.data.categories} value={chosenCategory} onChange={(k) => setCategory(k)} error={errors.category} />
      ) : null}
      <Field label={t('plans.name')} placeholder={t('ph.plans.name')} value={form.name} onChangeText={set('name')} error={errors.name} />
      <Field label={t('auth.phone')} placeholder={t('ph.auth.phone')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" error={errors.phone} />
      <Field label={t('auth.email')} placeholder={t('ph.auth.email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" error={errors.email} />
      <Field label={t('plans.address')} placeholder={t('ph.plans.address')} value={form.address} onChangeText={set('address')} error={errors.address} />
      <SelectField label={t('form.area')} value={form.area} onChange={set('area')} options={(config.data?.areas ?? []).map((a) => ({ key: a.key, label: a.label }))} />
      <Field label={t('plans.covered')} placeholder={t('ph.plans.covered')} value={form.covered} onChangeText={set('covered')} multiline error={errors.covered} />
      <Check label={t('plans.consent')} value={consent} onChange={setConsent} />
      {errors.consent ? <ErrorText>{errors.consent}</ErrorText> : null}
    </Sheet>
  );
}
