import { useCallback, useEffect, useRef, useState } from 'react';

export interface AntiCheatEventPayload {
  jenis: string;
  detail: string;
  durasiDetik?: number;
}

interface UseAntiCheatOptions {
  active: boolean;
  onViolation: (payload: AntiCheatEventPayload) => void;
}

export function useAntiCheat({ active, onViolation }: UseAntiCheatOptions) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const awayStartedAtRef = useRef<number | null>(null);
  const initialViewportRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const lastViolationTimeRef = useRef<Record<string, number>>({});
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;

  const emitThrottled = useCallback((payload: AntiCheatEventPayload, cooldownMs = 2500) => {
    const now = Date.now();
    const prev = lastViolationTimeRef.current[payload.jenis] || 0;
    if (now - prev < cooldownMs) return;
    lastViolationTimeRef.current[payload.jenis] = now;
    onViolationRef.current(payload);
  }, []);

  const enterFullscreen = useCallback(async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('portrait-primary').catch(() => undefined);
      }
    } catch {
      // iOS Safari tidak mendukung Fullscreen API penuh pada elemen non-video
    }
  }, []);

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    setIsDesktop(!coarse && window.innerWidth >= 900);
    initialViewportRef.current = { w: window.innerWidth, h: window.innerHeight };
  }, []);

  useEffect(() => {
    if (!active) return;

    document.body.classList.add('exam-printing-blocked');

    // Screen Wake Lock API (menjaga layar HP/tablet tidak mati saat ujian)
    let cancelled = false;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && !cancelled) {
          wakeLockRef.current = await nav.wakeLock.request('screen');
          setWakeLockActive(true);
        }
      } catch {
        setWakeLockActive(false);
      }
    };
    void requestWakeLock();

    const onFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && !window.matchMedia('(pointer: coarse)').matches && window.innerWidth >= 900) {
        emitThrottled({
          jenis: 'keluar_fullscreen',
          detail: 'Siswa keluar dari mode layar penuh (Fullscreen).',
        });
      }
    };

    const handleLeave = (source: string) => {
      if (awayStartedAtRef.current === null) {
        awayStartedAtRef.current = Date.now();
        emitThrottled({
          jenis: 'pindah_tab_aplikasi',
          detail: source,
          durasiDetik: 0,
        });
      }
    };

    const handleReturn = () => {
      if (awayStartedAtRef.current !== null) {
        const elapsedSec = Math.max(1, Math.round((Date.now() - awayStartedAtRef.current) / 1000));
        awayStartedAtRef.current = null;
        if (elapsedSec >= 2) {
          emitThrottled(
            {
              jenis: 'kembali_dari_luar',
              detail: `Kembali ke halaman ujian setelah meninggalkan layar selama ${elapsedSec} detik.`,
              durasiDetik: elapsedSec,
            },
            1000
          );
        }
      }
      if (!wakeLockRef.current) void requestWakeLock();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        handleLeave('Halaman ujian disembunyikan / berpindah tab atau aplikasi lain.');
      } else {
        handleReturn();
      }
    };

    const onBlur = () => {
      handleLeave('Jendela browser kehilangan fokus (berpindah jendela/aplikasi).');
    };

    const onFocus = () => {
      handleReturn();
    };

    const onResize = () => {
      const base = initialViewportRef.current;
      if (base.w <= 0 || base.h <= 0) return;
      const wRatio = window.innerWidth / base.w;
      const hRatio = window.innerHeight / base.h;
      // Deteksi split-screen / resize drastis (abaikan kemunculan keyboard virtual kecil di mobile)
      if ((wRatio < 0.78 || (hRatio < 0.58 && window.innerWidth >= 768)) && !document.fullscreenElement) {
        emitThrottled(
          {
            jenis: 'split_screen_resize',
            detail: `Perubahan ukuran jendela terdeteksi (${window.innerWidth}x${window.innerHeight}).`,
          },
          5000
        );
      }
    };

    const blockEvent = (e: Event) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;

      if (
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (ctrl && ['c', 'v', 'x', 'p', 's', 'u', 'a'].includes(key)) ||
        (ctrl && e.shiftKey && ['i', 'j', 'c', 's'].includes(key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        emitThrottled({
          jenis: 'pintasan_dilarang',
          detail: `Percobaan tombol terlarang (${e.key}).`,
        });
      }
    };

    const onCopyOrPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Izinkan ketik biasa di input/textarea isian/esai, namun blokir copy/paste/cut
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.type === 'paste' || e.type === 'copy' || e.type === 'cut') {
          e.preventDefault();
          emitThrottled({
            jenis: 'salin_tempel',
            detail: `Percobaan ${e.type} pada kolom jawaban.`,
          });
        }
        return;
      }
      e.preventDefault();
      emitThrottled({
        jenis: 'salin_tempel',
        detail: `Percobaan ${e.type} pada halaman soal.`,
      });
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('resize', onResize);
    document.addEventListener('contextmenu', blockEvent);
    document.addEventListener('dragstart', blockEvent);
    document.addEventListener('copy', onCopyOrPaste);
    document.addEventListener('cut', onCopyOrPaste);
    document.addEventListener('paste', onCopyOrPaste);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      cancelled = true;
      document.body.classList.remove('exam-printing-blocked');
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('contextmenu', blockEvent);
      document.removeEventListener('dragstart', blockEvent);
      document.removeEventListener('copy', onCopyOrPaste);
      document.removeEventListener('cut', onCopyOrPaste);
      document.removeEventListener('paste', onCopyOrPaste);
      window.removeEventListener('keydown', onKeyDown, true);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => undefined);
      }
    };
  }, [active, emitThrottled]);

  return {
    isFullscreen,
    isDesktop,
    wakeLockActive,
    enterFullscreen,
  };
}
