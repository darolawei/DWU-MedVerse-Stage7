import React, {useEffect, useRef, useState} from 'react';
import {postApi} from './api.js';
import {isPages} from './deployment.js';

const quiz = [
  ['Which chamber pumps to the aorta?', 'Left ventricle', 'Right ventricle'],
  ['Where does pulmonary gas exchange occur?', 'Alveoli', 'Trachea'],
  ['Which structure filters plasma?', 'Nephron', 'Ureter'],
];

export default function Tutor({organ = '', highlight = () => {}}) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const recognition = useRef(null);

  useEffect(() => () => {
    if (!recognition.current) return;
    recognition.current.onresult = null;
    recognition.current.onerror = null;
    recognition.current.onend = null;
    recognition.current.abort();
  }, []);

  async function ask(text = question) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setBusy(true);
    setResult(null);
    setError('');
    try {
      const answer = await postApi('ask', {question: trimmed, organ});
      setResult(answer);
      if (answer.highlight) highlight(answer.highlight);
    } catch (requestError) {
      setError(requestError.message === 'Failed to fetch'
        ? 'The tutor API is unavailable.'
        : requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function startMicrophone() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      setError('Speech recognition is unavailable in this browser.');
      return;
    }

    const session = new Speech();
    recognition.current = session;
    session.lang = 'en-US';
    session.onresult = event => {
      const transcript = event.results[0][0].transcript.slice(0, 500);
      setQuestion(transcript);
      ask(transcript);
    };
    session.onerror = () => setError('Microphone unavailable.');
    session.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    setError('');
    try {
      session.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setError('Microphone unavailable.');
    }
  }

  return <div>
    <h3>MEDVERSE AI TUTOR / 05</h3>
    <small>Education only. Keep patient information out of questions. {isPages
      ? 'The public demo searches bundled reference notes.'
      : 'Hosted mode sends questions to NVIDIA.'} Speech recognition may use browser cloud services.</small>
    <textarea value={question} maxLength={500} onChange={event => setQuestion(event.target.value)}
      placeholder="Ask about anatomy"/>
    <button disabled={busy || listening || !question.trim()} onClick={() => ask()}>Ask tutor</button>
    <button disabled={busy || listening} onClick={startMicrophone}>Microphone</button>
    {error && <p role="alert">{error}</p>}
    {result && <>
      <p>{result.mode}: {result.answer}</p>
      {result.sources.map(source => <p key={source.organ + source.url}>
        <a href={source.url} target="_blank" rel="noreferrer">Reference: {source.organ}</a>
      </p>)}
      <button onClick={() => {
        if (window.speechSynthesis) {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(result.answer));
        }
      }}>Read aloud</button>
    </>}
    <h3>Practice quiz</h3>
    <p>{quiz[quizIndex][0]}</p>
    {[1, 2].map(option => <button key={option} onClick={() => {
      if (option === 1) {
        setScore(value => value + 1);
        setQuizIndex(value => (value + 1) % quiz.length);
        setFeedback('Correct. Next topic.');
      } else {
        setFeedback('Review this topic and retry.');
      }
    }}>{quiz[quizIndex][option]}</button>)}
    <p>{feedback} Correct answers: {score}</p>
  </div>;
}
