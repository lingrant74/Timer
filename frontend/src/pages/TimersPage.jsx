import { useState, useEffect, useCallback } from 'react';
import { getTimers, createTimer, deleteTimer, modifyTimer } from '../api';
import TimerCard, { TimerHero } from '../components/TimerCard';
import { AnimatePresence } from 'motion/react';
import AddTimerForm from '../components/AddTimerForm';
import InstallInstructions, { needsInstall } from '../components/InstallInstructions';
import { NavBar, GlassButton, ListGroup, Row, Button, EmptyState, Banner, Sheet, Spinner } from '../ui/primitives';
import { toast } from '../ui/toast';
import { haptic } from '../ui/haptics';

export default function TimersPage({ t, lang, push }) {
  const [timers, setTimers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  const { subscriptionId, enabled, enable, error: pushError } = push;

  const loadTimers = useCallback(async () => {
    try {
      const data = await getTimers();
      setTimers(data);
      setFetchError(null);
    } catch {
      setFetchError(t.errorBackend);
    } finally {
      setLoaded(true);
    }
  }, [t.errorBackend]);

  useEffect(() => {
    loadTimers();
    const id = setInterval(loadTimers, 5000);
    return () => clearInterval(id);
  }, [loadTimers]);

  async function handleAdd({ name, durationSeconds, color }) {
    try {
      const timer = await createTimer({ name, durationSeconds, subscriptionId, color });
      setTimers((prev) => [timer, ...prev]);
      haptic('success');
      toast(t.timerStarted(name));
      return true;
    } catch {
      setFetchError(t.errorCreate);
      return false;
    }
  }

  async function handleModify(id, adjustSeconds) {
    try {
      const updated = await modifyTimer(id, adjustSeconds);
      setTimers((prev) => prev.map((tm) => (tm.id === id ? updated : tm)));
    } catch {
      setFetchError(t.errorCreate);
    }
  }

  async function handleDelete(id) {
    const previous = timers;
    setTimers((prev) => prev.filter((tm) => tm.id !== id));
    try {
      await deleteTimer(id);
      toast(t.timerDeleted, { icon: 'trash' });
    } catch {
      setTimers(previous);
      setFetchError(t.errorBackend);
    }
  }

  function turnOnNotifications() {
    if (needsInstall()) setInstallOpen(true);
    else enable();
  }

  // A timer whose end time has passed is finished even before the server marks it completed.
  const now = Math.floor(Date.now() / 1000);
  const isFinished = (tm) => tm.completed || tm.endTime <= now;
  const active = timers.filter((tm) => !isFinished(tm)).sort((a, b) => a.endTime - b.endTime);
  const completed = timers.filter(isFinished).sort((a, b) => b.endTime - a.endTime);

  return (
    <div className="page timers-page">
      <NavBar
        title={t.appTitle}
        subtitle={active.length ? t.timersSubActive(active.length) : null}
        actions={<GlassButton icon="plus" tint label={t.newTimer} onClick={() => setAdding(true)} />}
      />

      {pushError && <Banner>{pushError}</Banner>}
      {fetchError && <Banner action={<Button variant="plain" size="small" onClick={loadTimers}>{t.retry}</Button>}>{fetchError}</Banner>}

      {!loaded ? (
        <div className="page-loading"><Spinner label={t.loading} size={28} /></div>
      ) : active.length === 0 ? (
        <EmptyState
          icon="timer"
          title={t.noTimersTitle}
          message={t.noTimersSub}
          action={<Button onClick={() => setAdding(true)}>{t.newTimer}</Button>}
        />
      ) : (
        <>
          <AnimatePresence initial={false}>
            <TimerHero key={active[0].id} timer={active[0]} lang={lang} onDelete={handleDelete} onModify={handleModify} t={t} />
          </AnimatePresence>
          {active.length > 1 && (
            <ListGroup header={`${t.running} · ${active.length - 1}`} className="timer-list">
              <AnimatePresence initial={false}>
                {active.slice(1).map((timer) => (
                  <TimerCard key={timer.id} timer={timer} lang={lang} onDelete={handleDelete} onModify={handleModify} t={t} />
                ))}
              </AnimatePresence>
            </ListGroup>
          )}
        </>
      )}

      {completed.length > 0 && (
        <ListGroup header={`${t.completed} · ${completed.length}`} className="timer-list">
          <AnimatePresence initial={false}>
            {completed.map((timer) => (
              <TimerCard key={timer.id} timer={timer} lang={lang} onDelete={handleDelete} onModify={handleModify} t={t} />
            ))}
          </AnimatePresence>
        </ListGroup>
      )}

      {!enabled && (
        <ListGroup className="notify-callout">
          <Row
            icon="bellFill"
            iconColor="var(--orange)"
            title={t.notifications}
            subtitle={t.notificationsSub}
            accessory={<Button size="small" variant="tinted" onClick={turnOnNotifications}>{t.turnOn}</Button>}
          />
        </ListGroup>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title={t.newTimer} detent="auto"
        leading={<Button variant="plain" onClick={() => setAdding(false)}>{t.cancel}</Button>}>
        <AddTimerForm t={t} onAdd={async (timer) => { const ok = await handleAdd(timer); if (ok) setAdding(false); return ok; }} />
      </Sheet>

      <Sheet open={installOpen} onClose={() => setInstallOpen(false)} title={t.installRow} detent="auto"
        trailing={<Button variant="plain" className="is-bold" onClick={() => setInstallOpen(false)}>{t.done}</Button>}>
        <InstallInstructions t={t} />
      </Sheet>
    </div>
  );
}
