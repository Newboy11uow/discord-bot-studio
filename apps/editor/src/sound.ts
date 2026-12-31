let context: AudioContext | undefined;

// نغمة قصيرة مولدة، دون ملفات صوت خارجية
export function snap(): void {
  try {
    context ??= new AudioContext();
    void context.resume();
    const tone = context.createOscillator();
    const volume = context.createGain();
    const now = context.currentTime;
    tone.frequency.setValueAtTime(420, now);
    tone.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    volume.gain.setValueAtTime(0.08, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    tone.connect(volume).connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.12);
  } catch {
    // الصوت إضافة اختيارية
  }
}
