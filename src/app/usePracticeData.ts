import { useEffect, useRef, useState } from 'react';
import { mergeAttempts } from '../domain/practiceRecords.ts';
import { loadPracticeData, savePracticeData, STORAGE_KEY, type PracticeData, type StorageResult } from '../services/storage.ts';

export function usePracticeData() {
  const [stored, setStored] = useState(loadPracticeData);
  const current = useRef(stored);
  const unsaved = useRef(false);
  const pendingClear = useRef(false);

  function publish(value: StorageResult) {
    current.current = value;
    setStored(value);
  }

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if ((event.key === STORAGE_KEY || event.key === null) && !unsaved.current) publish(loadPracticeData());
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  function update(change: (data: PracticeData) => PracticeData, replaceUnsupported = false) {
    // Read the latest persisted snapshot before changing one part of the data.
    const latest = loadPracticeData();
    const base = unsaved.current
      ? { ...current.current.data, attempts: pendingClear.current || latest.warning
        ? current.current.data.attempts
        : mergeAttempts(latest.data.attempts, current.current.data.attempts) }
      : latest.warning ? current.current.data : latest.data;
    const data = change(base);
    const warning = latest.unsupportedVersion && !replaceUnsupported
      ? '本機紀錄版本較新，已暫停覆寫。請先確認或清除紀錄。'
      : savePracticeData(data);
    unsaved.current = warning !== null;
    pendingClear.current = unsaved.current && (replaceUnsupported || pendingClear.current);
    publish({ data, warning });
  }

  return { data: stored.data, warning: stored.warning, update };
}
