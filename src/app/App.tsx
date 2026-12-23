import { allChords } from '../domain/chordEngine.ts';

export function App() {
  return (
    <main style={{ maxWidth: '40rem', margin: '4rem auto', padding: '0 1.5rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>鋼琴和弦查詢練習</h1>
      <p>V0.1.0</p>
      <p>核心和弦引擎已建立，共支援 {allChords().length} 組根音與和弦類型。</p>
      <p>和弦查詢與鋼琴鍵盤將於 V0.2.0 提供。</p>
    </main>
  );
}
