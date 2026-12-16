import cases from './cases.json';

export const respiratoryCase = cases.find(item => item.id === 'resp');
export const lessonKey = 'medverse.respiratory-lesson.v1';
export const airwayTargets = ['Trachea', 'Bronchi'];
export const lessonStations = [
  {id: 'atlas', label: 'Atlas', title: 'Trace the airway',
    task: 'Select the trachea and bronchi in the Atlas. Follow how the large airway branches toward each lung.'},
  {id: 'vr', label: 'Immersive Lab', title: 'Observe breathing',
    task: 'Watch the lungs expand and the airflow markers reverse. You can do this on desktop or in VR.'},
  {id: 'pathology', label: 'Pathology', title: 'Examine a comparison specimen',
    task: 'Zoom in on the pneumonia specimen and answer the question beside it. This published sample illustrates impaired gas exchange. It is separate from the fictional hospital case.'},
  {id: 'hospital', label: 'Hospital', title: 'Assess the fictional patient',
    task: 'Ask the patient about their symptoms, review the vital signs, and open the synthetic results. Then submit your reasoning in the lesson assessment.'},
  {id: 'assessment', label: 'Assessment', title: 'Submit your case reasoning'},
];

export const assessment = [
  {question: respiratoryCase.question, options: respiratoryCase.options,
    correct: respiratoryCase.correct, feedback: respiratoryCase.feedback},
  {
    question: 'Which evidence most directly supports your decision to escalate?',
    options: ['The published pathology specimen alone', 'Worsening breathlessness together with the synthetic oxygen saturation of 88%', 'The presence of a cough alone'],
    correct: 1,
    feedback: 'The reported deterioration and low oxygen saturation in this simulation provide direct evidence of respiratory compromise. The separate specimen illustrates a possible mechanism.',
  },
];

export function startProgress() {
  return {step: 0, airways: [], breathing: false, specimen: false,
    hospital: {history: false, vitals: false, labs: false}, attempts: 0, result: null};
}

export function completedStations(progress) {
  return [
    airwayTargets.every(name => progress.airways.includes(name)),
    progress.breathing,
    progress.specimen,
    Object.values(progress.hospital).every(Boolean),
    Boolean(progress.result),
  ];
}

export function readProgress(storageKey = lessonKey) {
  try {
    const raw = JSON.parse(window.localStorage.getItem(storageKey));
    if (!raw || typeof raw !== 'object') return startProgress();
    const progress = startProgress();
    progress.airways = airwayTargets.filter(name => Array.isArray(raw.airways) && raw.airways.includes(name));
    progress.breathing = raw.breathing === true;
    progress.specimen = raw.specimen === true;
    for (const key of Object.keys(progress.hospital)) progress.hospital[key] = raw.hospital?.[key] === true;
    if (completedStations(progress).slice(0, 4).every(Boolean) && Array.isArray(raw.result?.answers) &&
      raw.result.answers.length === assessment.length &&
      assessment.every(({options}, index) => Number.isInteger(raw.result.answers[index]) &&
        Object.hasOwn(options, raw.result.answers[index]))) {
      progress.result = {answers: raw.result.answers};
      progress.attempts = Number.isSafeInteger(raw.attempts) && raw.attempts > 0 ? raw.attempts : 1;
    }
    const firstIncomplete = completedStations(progress).indexOf(false);
    const lastUnlocked = firstIncomplete < 0 ? lessonStations.length - 1 : firstIncomplete;
    progress.step = Number.isInteger(raw.step) ? Math.max(0, Math.min(raw.step, lastUnlocked)) : lastUnlocked;
    return progress;
  } catch {
    return startProgress();
  }
}
