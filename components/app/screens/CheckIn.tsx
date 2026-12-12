'use client';
/* Kelib-ketish: the mobile app's checkin.tsx — a teacher marks arrival and leaving by location. */
import { useRef, useState } from 'react';
import { errText } from '@/lib/lms';
import { app, type CheckRecord } from '../api';
import { clock, dayLabel, todayKey } from '../format';
import { t as tr, useT } from '../i18n';
import { Icon } from '../Icon';
import { Button, Empty, ErrorBox, Glass, IconTile, Loading, Pill, Row, Screen, Section, useAccent, useLoad } from '../kit';
import { C } from '../theme';

function meters(aLat: number, aLon: number, bLat: number, bLon: number) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLon = rad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function locate(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(tr('Brauzeringiz joylashuvni aniqlay olmaydi.')));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? tr('Joylashuv ruxsati o‘chirilgan. Brauzer sozlamalaridan bu sayt uchun joylashuvni yoqing.') : tr('Joylashuvni aniqlab bo‘lmadi. Qayta urinib ko‘ring.'))),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

export function CheckInScreen() {
  const t = useT();
  const a = useAccent();
  const q = useLoad(async () => {
    const [center, records] = await Promise.all([app.centerLocation().catch(() => null), app.myRecords(10)]);
    return { center, records };
  }, []);
  const [busy, setBusy] = useState<'in' | 'out' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const cam = useRef<HTMLInputElement>(null);

  const today = q.data?.records.find((r) => r.date?.slice(0, 10) === todayKey()) ?? null;
  const center = q.data?.center;

  const checkIn = async (selfie?: File) => {
    setBusy('in');
    setError(null);
    try {
      const pos = await locate();
      if (center) setDistance(meters(pos.latitude, pos.longitude, Number(center.latitude), Number(center.longitude)));
      const form = new FormData();
      form.append('latitude', String(pos.latitude));
      form.append('longitude', String(pos.longitude));
      if (selfie) form.append('selfie', selfie);
      await app.checkIn(form);
      q.reload();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  const checkOut = async () => {
    setBusy('out');
    setError(null);
    try {
      const pos = await locate();
      await app.checkOut(pos.latitude, pos.longitude);
      q.reload();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen back title={t('Kelib-ketish')}>
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : q.data ? (
        <>
          <Glass strong className="flex flex-col items-center gap-3 p-6">
            <span key={today ? (today.check_out ? 'out' : 'in') : 'none'} className="app-pop flex h-[92px] w-[92px] items-center justify-center rounded-full" style={{ background: today ? (today.check_out ? C.noneSoft : C.presentSoft) : a.soft }}>
              <Icon name={today ? (today.check_out ? 'checkAll' : 'arrived') : 'pin'} size={40} color={today ? (today.check_out ? C.ink2 : C.present) : a.tint} />
            </span>
            <h2 className="text-center text-[22px] font-bold tracking-[-0.4px]" style={{ color: C.ink }}>
              {!today ? t('Bugun hali belgilanmagan') : today.check_out ? t('Bugungi ish yakunlandi') : t('Siz markazdasiz')}
            </h2>
            <p className="max-w-md text-center text-[15px]" style={{ color: C.ink2 }}>
              {!today
                ? center
                  ? t('Markazdan {r} m radius ichida bo‘lsangiz belgilanadi.', { r: center.radius })
                  : t('Markaz manzili hali sozlanmagan. Administratorga ayting.')
                : today.check_out
                  ? t('Keldingiz {a}, ketdingiz {b}.', { a: clock(today.check_in), b: clock(today.check_out) })
                  : t('Kelgan vaqtingiz {a}. Ketayotganda “Ketdim” ni bosing.', { a: clock(today.check_in) })}
            </p>
            {distance !== null ? <Pill tone={center && distance <= center.radius ? 'present' : 'warn'} icon="pin" label={t('Markazgacha {n} m', { n: Math.round(distance) })} /> : null}
            {error ? (
              <p role="alert" className="flex w-full items-center gap-2 rounded-xl p-3 text-[14px] font-semibold" style={{ background: C.absentSoft, color: C.absent }}>
                <Icon name="error" size={18} color={C.absent} />
                <span className="flex-1">{error}</span>
              </p>
            ) : null}
            {!today && center ? (
              <div className="flex w-full max-w-md flex-col gap-2">
                <input
                  ref={cam}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) checkIn(f);
                  }}
                />
                <Button label={t('Keldim · selfi bilan')} icon="camera" onClick={() => cam.current?.click()} loading={busy === 'in'} disabled={!!busy} />
                <Button label={t('Selfisiz belgilash')} kind="glass" icon="arrived" onClick={() => checkIn()} disabled={!!busy} />
              </div>
            ) : null}
            {today && !today.check_out ? (
              <div className="w-full max-w-md">
                <Button label={t('Ketdim')} icon="logout" onClick={checkOut} loading={busy === 'out'} disabled={!!busy} />
              </div>
            ) : null}
          </Glass>

          {center ? (
            <Glass className="flex items-center gap-3 p-4">
              <IconTile icon="school" color={a.deep} bg={a.soft} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-semibold" style={{ color: C.ink }}>{center.name}</span>
                {center.address ? <span className="line-clamp-2 text-[13px] font-medium" style={{ color: C.ink3 }}>{center.address}</span> : null}
              </span>
            </Glass>
          ) : null}

          <Section title={t('Oxirgi kunlar')}>
            {q.data.records.length ? (
              <Glass className="px-4">
                {q.data.records.map((r: CheckRecord, i) => {
                  const k = r.date.slice(0, 10);
                  const isToday = k === todayKey();
                  return (
                    <Row
                      key={r.id}
                      last={i === q.data!.records.length - 1}
                      title={isToday ? t('Bugun') : dayLabel(k)}
                      subtitle={`${t('Keldi')} ${clock(r.check_in)} · ${t('Ketdi')} ${clock(r.check_out)}${r.distance ? ` · ${Math.round(Number(r.distance))} m` : ''}`}
                      right={r.check_out ? <Pill tone="none" label={t('Tugagan')} /> : isToday ? <Pill tone="present" label={t('Markazda')} /> : <Pill tone="warn" label={t('Ketish yo‘q')} />}
                    />
                  );
                })}
              </Glass>
            ) : (
              <Empty icon="calendar" title={t('Hali yozuv yo‘q')} />
            )}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
