'use client';
/* Coin: the mobile app's learn/market.tsx — shop, orders, leaderboard and coin history. */
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { coins as coinsApi, errText, fileUrl, type Product } from '@/lib/lms';
import { ddmm } from '../format';
import { useT } from '../i18n';
import { Icon } from '../Icon';
import { Avatar, Button, Chips, Empty, ErrorBox, Glass, Loading, Num, Pill, Row, Screen, Segmented, useLoad } from '../kit';
import { ChildPicker, Sheet, useWho } from '../learner';
import { C } from '../theme';

type Tab = 'shop' | 'orders' | 'top' | 'history';
const coin = (n: number) => Math.floor(n).toLocaleString('ru-RU');
const never = () => new Promise<never>(() => {});

export function MarketScreen() {
  const t = useT();
  const who = useWho();
  const [tab, setTab] = useState<Tab>('shop');
  const me = useLoad(() => (who.ready ? coinsApi.me(who.studentId) : never()), [who.studentId, who.ready]);
  const bal = me.data?.balance ?? 0;
  return (
    <Screen
      title={t('Coin')}
      subtitle={who.parent ? who.kids.child?.first_name : t('Coinlaringizni sovg‘aga almashtiring')}
      wide
      right={
        <span className="flex h-10 items-center gap-1.5 rounded-full bg-[#FFD866] px-3" aria-label={t('Balans {n} coin', { n: coin(bal) })}>
          <Icon name="coin" size={20} color="#B26B00" />
          <Num size={18} color="#6A3F00">{me.loading ? '…' : coin(bal)}</Num>
        </span>
      }>
      {who.parent ? <ChildPicker kids={who.kids.kids} child={who.kids.child} pick={who.kids.pick} /> : null}
      <Segmented value={tab} onChange={setTab} items={[{ key: 'shop', label: t('Do‘kon') }, { key: 'orders', label: t('Buyurtma') }, { key: 'top', label: t('Reyting') }, { key: 'history', label: t('Tarix') }]} />
      {!who.ready ? <Loading /> : null}
      {who.ready && tab === 'shop' ? <Shop studentId={who.studentId} balance={bal} onBought={me.reload} /> : null}
      {who.ready && tab === 'orders' ? <Orders studentId={who.studentId} /> : null}
      {who.ready && tab === 'top' ? <Top me={who.studentId} /> : null}
      {who.ready && tab === 'history' ? (
        me.loading ? (
          <Loading />
        ) : me.error && !me.data ? (
          <ErrorBox message={me.error} onRetry={me.reload} />
        ) : !me.data?.history.length ? (
          <Empty icon="history" title={t('Hali coin harakati yo‘q')} />
        ) : (
          <Glass strong className="p-2">
            {me.data.history.map((h, i, arr) => (
              <Row key={h.id} last={i === arr.length - 1} title={h.reason || (h.delta > 0 ? t('Coin') : t('Xarid'))} subtitle={ddmm(h.created_at)} right={<Num size={16} color={h.delta > 0 ? C.present : C.absent}>{h.delta > 0 ? '+' : ''}{Number(h.delta.toFixed(2))}</Num>} />
            ))}
          </Glass>
        )
      ) : null}
    </Screen>
  );
}

function Shop({ studentId, balance, onBought }: { studentId?: number; balance: number; onBought: () => void }) {
  const t = useT();
  const q = useLoad(() => coinsApi.market(studentId), [studentId]);
  const [cat, setCat] = useState('');
  const [open, setOpen] = useState<Product | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  if (q.loading) return <Loading />;
  if (q.error && !q.data) return <ErrorBox message={q.error} onRetry={q.reload} />;
  const d = q.data!;
  if (!d.enabled) return <Empty icon="bag" title={t('Market yopiq')} text={t('O‘quv markazingiz coin tizimini yoqqanda ochiladi.')} />;
  const list = d.products.filter((p) => !cat || p.category === cat);
  return (
    <>
      {d.categories.length > 1 ? <Chips value={cat} onChange={setCat} items={[{ key: '', label: t('Hammasi') }, ...d.categories.map((c) => ({ key: c, label: c }))]} /> : null}
      {toast ? <p role="status" className="app-in rounded-[18px] px-4 py-3 text-[14px] font-semibold" style={{ background: C.presentSoft, color: C.present }}>{toast}</p> : null}
      {!list.length ? (
        <Empty icon="bag" title={t('Hozircha mahsulot yo‘q')} />
      ) : (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
          {list.map((p, i) => {
            const out = p.stock <= 0;
            const short = p.price > balance;
            return (
              <button key={p.id} type="button" onClick={() => setOpen(p)} aria-label={`${p.name}, ${p.price} coin`} className="app-tap app-in app-glass app-glass-strong flex flex-col gap-2 rounded-[24px] p-2 text-left" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                <span className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[18px]" style={{ background: C.noneSoft }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.image ? <img src={fileUrl(p.image)} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="bag" size={32} color={C.ink3} />}
                  {out ? <span className="absolute inset-x-0 bottom-0 bg-[rgba(14,21,48,0.7)] py-1 text-center text-[12px] font-bold text-white">{t('Tugagan')}</span> : null}
                </span>
                <span className="line-clamp-2 px-1 text-[15px] font-semibold" style={{ color: C.ink }}>{p.name}</span>
                <span className="flex items-center gap-1 px-1 pb-1">
                  <Icon name="coin" size={16} color={C.warn} />
                  <Num size={16} color={short ? C.ink3 : C.ink}>{coin(p.price)}</Num>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {open ? (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <Buy
            p={open}
            balance={balance}
            studentId={studentId}
            onDone={() => {
              setOpen(null);
              setToast(t('Buyurtma qabul qilindi — markazdan olasiz'));
              setTimeout(() => setToast(null), 3500);
              q.reload();
              onBought();
            }}
          />
        </Sheet>
      ) : null}
    </>
  );
}

function Buy({ p, balance, studentId, onDone }: { p: Product; balance: number; studentId?: number; onDone: () => void }) {
  const t = useT();
  const { role } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const short = p.price - balance;
  return (
    <div className="flex flex-col gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.image ? <img src={fileUrl(p.image)} alt="" className="aspect-[1.4] w-full rounded-[18px] object-cover" style={{ background: C.noneSoft }} /> : null}
      {p.description ? <p className="text-[16px] leading-6" style={{ color: C.ink }}>{p.description}</p> : null}
      <div className="flex items-center justify-between">
        <span className="text-[15px]" style={{ color: C.ink2 }}>{t('Narxi')}</span>
        <Num size={20}>{coin(p.price)} coin</Num>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[15px]" style={{ color: C.ink2 }}>{t('Qoladi')}</span>
        <Num size={16} color={short > 0 ? C.absent : C.ink2}>{short > 0 ? t('{n} yetmaydi', { n: coin(short) }) : coin(balance - p.price)}</Num>
      </div>
      {err ? <p role="alert" className="rounded-2xl px-4 py-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>{err}</p> : null}
      <Button
        label={p.stock <= 0 ? t('Tugagan') : short > 0 ? t('Coin yetmaydi') : role === 'parent' ? t('Farzandim uchun olish') : t('Sotib olish')}
        icon="bag"
        loading={busy}
        disabled={p.stock <= 0 || short > 0}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await coinsApi.buy(p.id, studentId);
            onDone();
          } catch (e) {
            setErr(errText(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function Orders({ studentId }: { studentId?: number }) {
  const t = useT();
  const q = useLoad(() => coinsApi.orders(studentId), [studentId]);
  if (q.loading) return <Loading />;
  if (q.error && !q.data) return <ErrorBox message={q.error} onRetry={q.reload} />;
  if (!q.data?.length) return <Empty icon="bag" title={t('Buyurtma yo‘q')} text={t('Sotib olgan sovg‘alaringiz shu yerda chiqadi.')} />;
  return (
    <Glass strong className="p-2">
      {q.data.map((o, i, arr) => (
        <Row
          key={o.id}
          last={i === arr.length - 1}
          title={o.product_name}
          subtitle={`${coin(o.price)} coin · ${ddmm(o.created_at)}${o.note ? ` · ${o.note}` : ''}`}
          right={o.status === 'delivered' ? <Pill tone="present" label={t('Berildi')} /> : o.status === 'cancelled' ? <Pill tone="absent" label={t('Bekor')} /> : <Pill tone="warn" label={t('Kutilmoqda')} />}
        />
      ))}
    </Glass>
  );
}

function Top({ me }: { me?: number }) {
  const t = useT();
  const { user } = useAuth();
  const [scope, setScope] = useState<'group' | 'branch'>('group');
  const q = useLoad(() => coinsApi.leaderboard(scope), [scope]);
  const mine = Number(me ?? user?.id);
  return (
    <>
      <Chips value={scope} onChange={setScope} items={[{ key: 'group', label: t('Guruhim') }, { key: 'branch', label: t('Filial') }]} />
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : !q.data?.length ? (
        <Empty icon="trophy" title={t('Reyting bo‘sh')} />
      ) : (
        <Glass strong className="p-2">
          {q.data.map((r, i, arr) => (
            <Row
              key={r.student_id}
              last={i === arr.length - 1}
              left={
                <span className="flex items-center gap-2">
                  <Num size={15} color={r.rank <= 3 ? C.warn : C.ink3} className="w-[26px] text-center">{r.rank}</Num>
                  <Avatar src={r.image ? fileUrl(r.image) : undefined} person={{ first_name: r.name }} size={36} />
                </span>
              }
              title={r.student_id === mine ? `${r.name} (${t('siz')})` : r.name}
              right={<Num size={16}>{coin(r.coins)}</Num>}
            />
          ))}
        </Glass>
      )}
    </>
  );
}
