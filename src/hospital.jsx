import React, {Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {Html} from '@react-three/drei';
import cases from './cases.json';
import {postApi} from './api.js';
import {isPages} from './deployment.js';
import useImmersiveVR from './useImmersiveVR.js';
import useInterviewSpeech from './useInterviewSpeech.js';
import ModelBoundary from './ModelBoundary.jsx';
import HospitalRoom from './HospitalRoom.jsx';

const handovers = {
  fever: 'An adult has come in with a fever. Establish the symptom timeline and exposure history, then review the observations and microscopy from this fictional case.',
  resp: 'An adult has arrived with increasing breathlessness. Compare their history with the bedside observations and synthetic report before choosing a response.',
  maternal: 'This is an obstetric assessment scenario. Compare the reported symptoms with the observations and synthetic tests, then choose how to escalate the case.',
};
const suggestedQuestions = {
  fever: ['When did the fever start?', 'Have you had any chills?', 'Were you bitten by mosquitoes?'],
  resp: ['When did this start?', 'Are you coughing?', 'How is your breathing now?'],
  maternal: ['How far along are you?', 'Can you describe your headache?', 'Has your vision changed?'],
};

export default function Hospital({lessonProgress, onLessonReview}) {
  const guided = Boolean(lessonProgress);
  const [caseIndex, setCaseIndex] = useState(() => guided ? cases.findIndex(item => item.id === 'resp') : 0);
  const [renderer, setRenderer] = useState(null);
  const [station, setStation] = useState('');
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState([]);
  const [voiceOn, setVoiceOn] = useState(!guided);
  const [scriptedPractice, setScriptedPractice] = useState(guided);
  const [nimMode, setNimMode] = useState('');
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState(lessonProgress?.vitals || false);
  const [lab, setLab] = useState(lessonProgress?.labs || false);
  const [writtenHistory, setWrittenHistory] = useState(false);
  const [choice, setChoice] = useState(-1);
  const [note, setNote] = useState('');
  const activeRequest = useRef(null);
  const messages = useRef(null);
  const caseData = cases[caseIndex];
  const {enter, exit, phase, status} = useImmersiveVR(renderer, 'Desktop preview');
  const {available, speaker, voiceNotice, stop, play, beginQuestion} = useInterviewSpeech();
  const historyReviewed = turns.some(turn => turn.answer);

  useEffect(() => () => activeRequest.current?.abort(), []);
  useEffect(() => {
    if (isPages) return;
    const controller = new AbortController();
    fetch('/api/health', {signal: controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(health => { if (health && !controller.signal.aborted) setNimMode(health.mode); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (messages.current) messages.current.scrollTop = messages.current.scrollHeight;
  }, [turns]);

  const selectStation = useCallback(next => {
    setStation(next);
    if (next === 'monitor') {
      setSeen(true);
      onLessonReview?.('vitals');
    }
  }, [onLessonReview]);

  function selectCase(next) {
    stop();
    setCaseIndex(next);
    setStation('');
    setQuestion('');
    setTurns([]);
    setSeen(false);
    setLab(false);
    setChoice(-1);
    setNote('');
  }

  function startBriefing() {
    selectStation('briefing');
    if (voiceOn) play('doctor', handovers[caseData.id], caseData.id);
  }

  async function ask(text = question) {
    const spokenQuestion = text.trim();
    if (!spokenQuestion || activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    const recentTopics = turns.findLast(turn => turn.topics?.length)?.topics || [];
    const history = turns.filter(turn => turn.answer).slice(-4).map(turn => ({
      question: turn.question,
      answer: turn.answer,
    }));
    const turn = {id: turns.length + 1, question: spokenQuestion, pending: true};
    function finishTurn(result) {
      setTurns(current => current.map(item => item.id === turn.id
        ? {...item, pending: false, ...result}
        : item));
    }

    selectStation('patient');
    setBusy(true);
    setQuestion('');
    setTurns(current => [...current, turn]);
    const speakReply = voiceOn ? beginQuestion(spokenQuestion, caseData.id) : null;
    try {
      const result = await postApi('interview', {
        case_id: caseData.id,
        question: spokenQuestion,
        recent_topics: recentTopics,
        history,
        allow_scripted_fallback: scriptedPractice,
      }, {signal: controller.signal});
      if (controller.signal.aborted) return;
      finishTurn({...result, topics: Array.isArray(result.topics) ? result.topics : []});
      if (result.answer) onLessonReview?.('history');
      speakReply?.(result.answer);
    } catch (requestError) {
      if (controller.signal.aborted) return;
      const message = [401, 422, 429, 503].includes(requestError.status)
        ? requestError.message : 'The interview API is unavailable. Check that the MedVerse server is running.';
      finishTurn({error: message});
      setQuestion(current => current || spokenQuestion);
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function exportFeedback() {
    const report = {
      case: caseData.id,
      historyReviewed,
      vitalsReviewed: seen,
      labsReviewed: lab,
      reasoningCorrect: choice === caseData.correct,
      feedback: note,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'practice-feedback.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section className="clinical-hospital">
    <header className="ward-header">
      <div><small>DWU MEDVERSE / CLINICAL HOSPITAL</small><h2>Bedside case simulation</h2></div>
      <label>Fictional case <select value={caseIndex} disabled={busy || guided} onChange={event => selectCase(+event.target.value)}>
        {cases.map((entry, index) => <option value={index} key={entry.id}>{entry.title}</option>)}
      </select></label>
    </header>

    <div className="ward-layout">
      <div>
        <div className="ward-stage">
          <Canvas shadows camera={{position: [3.33, 2.64, 1.92], fov: 39}}
            onCreated={({gl}) => { gl.xr.enabled = true; setRenderer(gl); }}>
            <ModelBoundary>
              <Suspense fallback={<Html center>Loading the ward...</Html>}>
                <HospitalRoom caseData={caseData} station={station} revealed={seen} speaker={speaker}
                  onAction={selectStation} immersive={phase === 'active'}/>
              </Suspense>
            </ModelBoundary>
          </Canvas>
        </div>
        <div className="ward-actions">
          <button aria-pressed={station === 'briefing'} onClick={startBriefing}>Clinician briefing</button>
          <button aria-pressed={station === 'patient'} onClick={() => selectStation('patient')}>Speak to patient</button>
          <button aria-pressed={station === 'monitor'} onClick={() => selectStation('monitor')}>Review vital signs</button>
        </div>
        <p className="ward-hint">Select the clinician, patient, or monitor in the room. Drag to look around.</p>
        <div className="ward-actions">
          <button disabled={!renderer || phase !== 'idle'} onClick={enter}>Enter VR</button>
          <button disabled={phase !== 'active'} onClick={exit}>Exit VR</button>
          <small role="status">{status}</small>
        </div>
      </div>

      <aside className="ward-chart">
        <div aria-live="polite" className="ward-brief">
          <small>CASE HANDOVER</small>
          <h3>{caseData.title}</h3>
          {station ? <p>{handovers[caseData.id]}</p>
            : <button onClick={startBriefing}>Start case</button>}
        </div>
        <section>
          <h3>Patient interview</h3>
          {nimMode === 'offline' && !scriptedPractice &&
            <p role="status">Configure NVIDIA NIM on the backend for AI replies, or enable scripted practice below.</p>}
          {isPages ? <p>Public demo. Patient replies use the fictional case script.</p>
            : <label className="ward-mode"><input type="checkbox" checked={scriptedPractice} disabled={busy}
              onChange={event => setScriptedPractice(event.target.checked)}/> Allow scripted practice if NVIDIA is unavailable</label>}
          {available ? (
            <div className="ward-voice">
              <label><input type="checkbox" checked={voiceOn} onChange={event => {
                setVoiceOn(event.target.checked);
                if (!event.target.checked) stop();
              }}/> Speak interview</label>
              {speaker && <button onClick={() => stop()}>Stop audio</button>}
            </div>
          ) : <p>Voice playback is unavailable in this browser.</p>}
          {voiceNotice && <p role="status">{voiceNotice}</p>}
          <form onSubmit={event => { event.preventDefault(); ask(); }}>
            <label className="ward-question">Question
              <input value={question} maxLength={300} onChange={event => setQuestion(event.target.value)} placeholder="Ask fictional patient"/>
            </label>
            <button type="submit" disabled={busy || !question.trim()}>{busy ? 'Asking...' : 'Ask'}</button>
          </form>
          {!turns.length && <div className="ward-suggestions" aria-label="Suggested questions">
            {suggestedQuestions[caseData.id].map(text => (
              <button key={text} disabled={busy} onClick={() => ask(text)}>{text}</button>
            ))}
          </div>}
          {turns.length > 0 && <div ref={messages} role="log" className="ward-dialogue" aria-label="Interview transcript">
            {turns.map(turn => <div className="ward-turn" key={turn.id}>
              <div className="ward-message ward-doctor">
                <strong>Doctor</strong><p>{turn.question}</p>
                {available && <button onClick={() => play('doctor', turn.question, caseData.id)}>Replay doctor</button>}
              </div>
              {turn.answer && <div className="ward-message ward-patient">
                <strong>Patient</strong><p>{turn.answer}</p>
                <div className="ward-message-actions">
                  <small>{turn.mode}</small>
                  {available && <button onClick={() => play('patient', turn.answer, caseData.id)}>Replay patient</button>}
                </div>
              </div>}
              {turn.pending && <p>Waiting for the patient's answer...</p>}
              {turn.error && <p role="alert">{turn.error}</p>}
            </div>)}
          </div>}
          {!isPages && <small>Use fictional questions. Hosted mode sends the current question and recent interview turns to NVIDIA.</small>}
          {guided && <div className="lesson-written-history">
            <button aria-expanded={writtenHistory} aria-controls="lesson-written-history" onClick={() => {
              setWrittenHistory(current => !current);
              onLessonReview('history');
            }}>{writtenHistory ? 'Hide written patient history' : 'Read written patient history'}</button>
            <p id="lesson-written-history" hidden={!writtenHistory}>{caseData.history}</p>
          </div>}
        </section>
        <section>
          <h3>Observations and results</h3>
          {seen && <dl className="ward-vitals">{Object.entries(caseData.vitals).map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}</dl>}
          <button onClick={() => { setLab(true); onLessonReview?.('labs'); }}>Review synthetic labs</button>
          {lab && <p>{caseData.labs}</p>}
        </section>
      </aside>
    </div>

    {!guided && <section className="ward-assessment">
      <h3>Case reasoning</h3>
      <p>{caseData.question}</p>
      {available && <button onClick={() => play('doctor', caseData.question, caseData.id)}>Read reasoning question</button>}
      <div className="ward-actions">{caseData.options.map((option, index) => (
        <button key={option} aria-pressed={choice === index} disabled={choice !== -1} onClick={() => setChoice(index)}>{option}</button>
      ))}</div>
      {choice !== -1 && <p role="status">{choice === caseData.correct ? 'Correct. ' : 'Review. '}{caseData.feedback}</p>}
      <p>Practice checklist: history {historyReviewed ? 1 : 0}/1, vitals {seen ? 1 : 0}/1, labs {lab ? 1 : 0}/1, reasoning {choice === caseData.correct ? 1 : 0}/1.</p>
      <label className="ward-question">Lecturer feedback (local draft only)<textarea value={note} onChange={event => setNote(event.target.value)}/></label>
      <button onClick={exportFeedback}>Export practice feedback</button>
      <p><a href={caseData.source} target="_blank" rel="noreferrer">Suggested WHO reading</a></p>
    </section>}
  </section>;
}
