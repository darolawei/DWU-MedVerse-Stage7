import interviewCases from '../backend/interview_cases.json';
import knowledge from '../backend/knowledge.json';
import pathology from '../backend/pathology.json';

const interviewTopics = {
  timeline: /\b(when|how long|how many (days|hours)|start(?:ed)?|begin)\b/i,
  worsening: /\b(worse|worsening|better|changed|getting harder)\b/i,
  pregnancy: /\b(pregnant|pregnancy|how far along|weeks along)\b/i,
  breathing: /\b(breath(?:e|ing|less(?:ness)?)?|winded)\b/i,
  cough: /\bcough(?:ing|ed)?\b/i,
  fever: /\b(fever(?:ish)?|chills|shivering|felt hot)\b/i,
  exposure: /\b(mosquito(?:es)?|bites?|bitten|exposure)\b/i,
  headache: /\b(headache|head hurts|pain in your head)\b/i,
  vision: /\b(vision|blurry|blurred|eyesight|seeing clearly)\b/i,
  opening: /\b(hello|hi|what brings you|how are you|how (?:do you|have you been) feel(?:ing)?|symptoms)\b/i,
};

function interview({case_id: caseId, question, recent_topics: recentTopics}) {
  const script = interviewCases[caseId];
  const mode = 'Scripted case dialogue';
  if (/\b(chart|lab(?:s|oratory)?|diagnosis|prescription|blood pressure|oxygen saturation|spo2|test results?)\b/i.test(question)) {
    return {answer: "I haven't been told the results. Could you check my chart?", mode, topics: []};
  }
  let topics = Object.keys(interviewTopics).filter(topic => script[topic] && interviewTopics[topic].test(question));
  if (!topics.length && /\b(tell me more|describe that|what about it)\b/i.test(question)) {
    topics = recentTopics.filter(topic => script[topic]);
  }
  topics = topics.slice(0, topics[0] === 'timeline' || topics[0] === 'worsening' ? 1 : 2);
  return {answer: topics.map(topic => script[topic]).join(' ') || "I'm not sure about that, doctor.", mode, topics};
}

const searchTerms = text => text.toLowerCase().match(/[a-z]{4,}/g) || [];

function tutor({question, organ}) {
  const mode = 'Local reference notes';
  if (/\b(diagnose|prescribe|dosage|my symptoms|patient name|my chest pain)\b/i.test(question)) {
    return {answer: 'Ask about an anatomy structure or a fictional case to browse the teaching references.',
      mode, sources: []};
  }
  const terms = new Set(searchTerms(question));
  const focus = organ.toLowerCase();
  const [best] = [...knowledge, ...pathology].map(row => {
    const name = row.organ.toLowerCase();
    const words = new Set(searchTerms(row.organ + ' ' + row.text));
    const score = [...terms].filter(term => words.has(term)).length +
      (focus === name || question.toLowerCase().includes(name) ? 3 : 0);
    return {row, score};
  }).sort((a, b) => b.score - a.score);
  if (!best?.score) return {answer: 'Try naming a structure such as the heart, lungs, or kidneys.', mode, sources: []};
  const {organ: name, text, url} = best.row;
  return {answer: text, mode, highlight: name, sources: [{organ: name, url}]};
}

export const pagesPractice = {interview, ask: tutor};
