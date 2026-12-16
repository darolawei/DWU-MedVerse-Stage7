import {useCallback, useEffect, useRef, useState} from 'react';

function selectVoice(speech, speaker, patient) {
  const english = speech.getVoices().filter(voice => voice.lang.toLowerCase().startsWith('en'));
  const local = english.filter(voice => voice.localService);
  const voices = local.length ? local : english;
  const clinician = voices.find(voice => /david|mark|george|daniel|alex|fred|ryan|guy/i.test(voice.name))
    || voices.find(voice => voice.default) || voices[0];
  if (speaker === 'doctor') return clinician;
  const others = voices.filter(voice => voice !== clinician);
  if (patient === 'maternal') {
    return others.find(voice => /zira|samantha|karen|susan|hazel|aria|jenny/i.test(voice.name))
      || others[0] || clinician;
  }
  return others[0] || clinician;
}

export default function useInterviewSpeech() {
  const synthesis = typeof window !== 'undefined' && window.SpeechSynthesisUtterance
    ? window.speechSynthesis : null;
  const [speaker, setSpeaker] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');
  const active = useRef(null);
  const generation = useRef(0);

  const stop = useCallback((update = true) => {
    generation.current += 1;
    if (active.current) {
      active.current.finish(update);
      synthesis.cancel();
    }
  }, [synthesis]);

  useEffect(() => () => stop(false), [stop]);

  function speakLine(role, text, patient) {
    if (!synthesis || !text) return Promise.resolve();
    const utterance = new window.SpeechSynthesisUtterance(text);
    const voice = selectVoice(synthesis, role, patient);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en';
    utterance.rate = role === 'doctor' ? 0.94 : 0.91;
    utterance.pitch = role === 'doctor' ? 0.94 : patient === 'maternal' ? 1.12 : 1.03;

    return new Promise(resolve => {
      function finish(update = true) {
        if (active.current?.utterance !== utterance) return;
        active.current = null;
        clearTimeout(timer);
        if (update) setSpeaker('');
        resolve();
      }
      const timer = setTimeout(() => {
        finish();
        synthesis.cancel();
        setVoiceNotice('Voice playback timed out. You can replay the line below.');
      }, Math.max(8000, 3000 + text.length * 100));
      active.current = {utterance, finish};
      utterance.onstart = () => {
        if (active.current?.utterance === utterance) setSpeaker(role);
      };
      utterance.onend = () => finish();
      utterance.onerror = () => {
        if (active.current?.utterance !== utterance) return;
        setVoiceNotice('Voice playback is unavailable. The conversation is shown below.');
        finish();
      };
      try {
        synthesis.speak(utterance);
      } catch {
        utterance.onerror();
      }
    });
  }

  function play(role, text, patient) {
    stop();
    setVoiceNotice('');
    return speakLine(role, text, patient);
  }

  function beginQuestion(question, patient) {
    const done = play('doctor', question, patient);
    const ticket = generation.current;
    return async text => {
      await done;
      if (generation.current === ticket) {
        await speakLine('patient', text, patient);
      }
    };
  }

  return {available: Boolean(synthesis), speaker, voiceNotice, stop, play, beginQuestion};
}
