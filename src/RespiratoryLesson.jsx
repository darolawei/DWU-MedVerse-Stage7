import React, {useState} from 'react';
import {airwayTargets, assessment, completedStations, lessonStations, respiratoryCase} from './respiratoryLesson.js';

function CheckList({items}) {
  return <ul className="lesson-checklist">
    {items.map(([label, done]) => <li key={label}>{label} <strong>{done ? 'Complete' : 'To do'}</strong></li>)}
  </ul>;
}

function BreathingCheck({done, onComplete}) {
  const [wrong, setWrong] = useState(false);
  return <div className="lesson-check">
    <p>During inhalation, which way do the airflow markers move?</p>
    {done ? <p role="status">Complete. Air moves through the trachea and bronchi toward the lungs.</p> : <>
      <div className="row">
        <button onClick={onComplete}>Toward the lungs</button>
        <button onClick={() => setWrong(true)}>Away from the lungs</button>
      </div>
      {wrong && <p role="status">Watch the inhalation phase again and check the direction of the markers.</p>}
    </>}
  </div>;
}

export function LessonGuide({progress, saving, onGo, onCompleteBreathing}) {
  const done = completedStations(progress);
  const firstIncomplete = done.indexOf(false);
  const unlocked = firstIncomplete < 0 ? done.length - 1 : firstIncomplete;
  const station = lessonStations[progress.step];
  return <section className="lesson-guide" aria-labelledby="lesson-title">
    <header className="lesson-heading">
      <div><h1 id="lesson-title">Respiratory assessment lesson</h1>
        <p>Follow a fictional adult with worsening breathlessness across four stations.</p></div>
      <span role="status">{done.filter(Boolean).length} of {done.length} complete</span>
    </header>
    <ol className="lesson-steps" aria-label="Lesson stations">
      {lessonStations.map(({id, label}, index) => <li key={id}>
        <button aria-current={index === progress.step ? 'step' : undefined} disabled={index > unlocked}
          onClick={() => onGo(index)}>{label}{done[index] && <span className="lesson-done">Complete</span>}</button>
      </li>)}
    </ol>
    <div className="lesson-instruction">
      <div>
        <h2>{station.title}</h2>
        {station.task && <p>{station.task}</p>}
        {station.id === 'atlas' && <CheckList items={airwayTargets.map(name => [name, progress.airways.includes(name)])}/>}
        {station.id === 'vr' && <BreathingCheck done={progress.breathing} onComplete={onCompleteBreathing}/>}
        {station.id === 'pathology' && done[2] && <p role="status">Specimen question complete.</p>}
        {station.id === 'hospital' && <CheckList items={[
          ['Patient history', progress.hospital.history], ['Vital signs', progress.hospital.vitals],
          ['Synthetic results', progress.hospital.labs],
        ]}/>}
      </div>
      {progress.step < done.length - 1 && <button className="lesson-primary" disabled={!done[progress.step]}
        onClick={() => onGo(progress.step + 1)}>Continue to {lessonStations[progress.step + 1].label}</button>}
    </div>
    <small>{saving ? 'Progress stays in this browser.' : 'Browser storage is unavailable. Progress lasts until you close or reload this page.'}</small>
  </section>;
}

function exportResult(progress) {
  const {answers} = progress.result;
  const report = {
    lesson: 'Respiratory assessment',
    case: respiratoryCase.id,
    attempts: progress.attempts,
    score: assessment.filter((item, index) => item.correct === answers[index]).length,
    total: assessment.length,
    stations: lessonStations.map((station, index) => ({station: station.label, complete: completedStations(progress)[index]})),
    responses: assessment.map((item, index) => ({
      question: item.question, answer: item.options[answers[index]], correct: answers[index] === item.correct,
    })),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'respiratory-lesson-results.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LessonAssessment({progress, onSubmit}) {
  const [draft, setDraft] = useState(() => assessment.map(() => -1));
  const [retrying, setRetrying] = useState(false);
  const result = progress.result;
  const answers = result?.answers;
  if (result && !retrying) {
    const correct = assessment.filter((item, index) => item.correct === answers[index]).length;
    return <section className="lesson-panel" aria-labelledby="results-heading">
      <h2 id="results-heading">Lesson results</h2>
      <p>{correct} of {assessment.length} correct · Attempt {progress.attempts}</p>
      <ol className="lesson-results">
        {assessment.map((item, index) => <li key={item.question}>
          <h3>{item.question}</h3>
          <p>Your answer: {item.options[answers[index]]}. <strong>{answers[index] === item.correct ? 'Correct' : 'Review'}</strong></p>
          <p>{item.feedback}</p>
        </li>)}
      </ol>
      <div className="row">
        <button className="lesson-primary" onClick={() => exportResult(progress)}>Export lesson results</button>
        <button onClick={() => { setDraft(assessment.map(() => -1)); setRetrying(true); }}>Try assessment again</button>
      </div>
      <p><a href="https://www.who.int/tools/triage" target="_blank" rel="noreferrer">WHO emergency triage reference</a></p>
    </section>;
  }
  return <form className="lesson-panel" onSubmit={event => {
    event.preventDefault();
    if (draft.some(answer => answer < 0)) return;
    onSubmit(draft);
    setRetrying(false);
  }}>
    <h2>{respiratoryCase.title}</h2>
    <details>
      <summary>Review fictional case details</summary>
      <p>{respiratoryCase.history}</p>
      <dl className="ward-vitals">{Object.entries(respiratoryCase.vitals).map(([key, value]) => (
        <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
      ))}</dl>
      <p>{respiratoryCase.labs}</p>
    </details>
    {assessment.map((item, index) => <fieldset key={item.question}>
      <legend>{item.question}</legend>
      {item.options.map((option, answer) => <label key={option}>
        <input type="radio" name={'lesson-answer-' + index} checked={draft[index] === answer}
          onChange={() => setDraft(current => current.map((value, slot) => slot === index ? answer : value))}/>
        {option}
      </label>)}
    </fieldset>)}
    <button className="lesson-primary" type="submit" disabled={draft.some(answer => answer < 0)}>Submit reasoning</button>
    {retrying && <button type="button" onClick={() => setRetrying(false)}>Return to results</button>}
  </form>;
}
