const openStax = 'https://openstax.org/books/anatomy-and-physiology-2e/pages/';
const blue = '#79b5ff';
const red = '#ff7787';
const teal = '#70f3d9';
const gold = '#ffce69';
const violet = '#d7a8ff';

// A string uses a mesh's center. [name, x, y, z] offsets from that center in
// the displayed model's coordinates. Named landmarks can mark off-model endpoints.
export const organSimulations = {
  heart: {
    title: 'Heartbeat and circulation',
    short: 'Heartbeat',
    description: 'Follow blood through the chambers, valves, lungs, and body.',
    source: openStax + '20-5-circulatory-pathways',
    legend: [['#609fff', 'Oxygen-poor blood'], ['#ff6575', 'Oxygen-rich blood']],
  },
  lungs: {
    title: 'Inhalation and exhalation',
    short: 'Breathing',
    description: 'The lungs expand as air enters through the trachea and bronchi. Watch the markers reverse when the lungs recoil.',
    source: openStax + '22-3-the-process-of-breathing',
    legend: [[teal, 'Inhaled air'], [gold, 'Exhaled air']],
    landmarks: {'Outside air': ['Trachea', 0, 0.15, 0.02]},
    routes: [
      {mode: 'breath', stops: ['Outside air', 'Trachea', ['Bronchi', 0, 0.08, 0], 'Left lung']},
      {mode: 'breath', stops: ['Outside air', 'Trachea', ['Bronchi', 0, 0.08, 0], 'Right lung']},
    ],
  },
  brain: {
    title: 'Motor signals and coordination',
    short: 'Motor signals',
    description: 'Follow an example motor command from the cortex through the brainstem toward the spinal cord. The cerebellum helps fine-tune movement.',
    source: openStax + '14-3-motor-responses',
    legend: [[gold, 'Motor command'], [violet, 'Cerebellar coordination']],
    landmarks: {'To spinal cord': ['Brainstem', 0, -0.19, 0.04]},
    routes: [
      {color: gold, mode: 'pulse', stops: [['Brain (cerebrum)', 0.07, 0.12, 0.01], 'Brainstem', 'To spinal cord']},
      {color: violet, mode: 'pulse', stops: [['Cerebellum', -0.08, 0, 0], 'Cerebellum', ['Brainstem', 0, 0.055, 0]]},
    ],
  },
  liver: {
    title: 'Blood processing and bile drainage',
    short: 'Liver function',
    description: 'Nutrient-rich portal blood enters the liver for processing. Bile made by liver cells drains into bile ducts and can reach the small intestine.',
    source: openStax + '23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder',
    legend: [[violet, 'Portal blood'], [teal, 'Bile']],
    landmarks: {'Portal inflow': ['Porta hepatis', -0.31, -0.09, 0.055], 'Bile outflow': ['Porta hepatis', 0.28, -0.11, 0.07]},
    routes: [
      {color: violet, stops: ['Portal inflow', 'Porta hepatis', 'Right anterosuperior segment']},
      {color: teal, stops: ['Left anterolateral segment', ['Porta hepatis', 0.02, -0.02, 0.03], 'Bile outflow']},
    ],
  },
  kidney: {
    title: 'Filtration and urine drainage',
    short: 'Kidney filtration',
    description: 'Filtration begins in glomeruli in the cortex. After the tubules reabsorb water and solutes, the remaining fluid drains through collecting ducts at the renal papillae.',
    source: openStax + '25-4-microscopic-anatomy-of-the-kidney',
    legend: [[red, 'Blood supply'], [gold, 'Filtrate and urine']],
    landmarks: {'Renal artery': ['Hilum of kidney', 0.26, 0.03, 0.09], 'To ureter': ['Hilum of kidney', 0.20, -0.21, 0.04]},
    routes: [
      {color: red, stops: ['Renal artery', 'Hilum of kidney', ['Outer cortex of kidney', -0.10, 0.075, 0.025]]},
      {color: gold, stops: [['Outer cortex of kidney', -0.10, 0.075, 0.025], ['Renal pyramid', -0.05, -0.07, 0.01],
        'Renal papilla', ['Hilum of kidney', 0.01, -0.02, 0.015], 'To ureter']},
    ],
  },
  pancreas: {
    title: 'Digestive enzyme secretion',
    short: 'Enzyme secretion',
    description: 'Digestive secretions produced throughout the pancreas collect in ducts and travel toward the duodenum.',
    source: openStax + '23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder',
    legend: [[teal, 'Pancreatic secretions']],
    landmarks: {'To duodenum': ['Head of pancreas', 0.21, -0.10, 0.08]},
    routes: [{color: teal, stops: ['Tail of pancreas', 'Body of pancreas', 'Neck of pancreas', 'Head of pancreas', 'To duodenum']}],
  },
  spleen: {
    title: 'Blood filtration in the spleen',
    short: 'Splenic filtration',
    description: 'Blood enters at the hilum and passes through the spleen. In the red pulp, macrophages remove old or damaged red blood cells before blood returns to circulation.',
    source: openStax + '21-1-anatomy-of-the-lymphatic-and-immune-systems',
    legend: [[red, 'Arterial inflow'], [blue, 'Venous return']],
    landmarks: {'Splenic artery': ['Hilum of spleen', -0.25, 0.09, 0.08], 'Splenic vein': ['Hilum of spleen', -0.25, -0.10, 0.08]},
    routes: [
      {color: red, stops: ['Splenic artery', 'Hilum of spleen', ['Diaphragmatic surface of spleen', 0.035, 0.025, 0.015]]},
      {color: blue, stops: [['Diaphragmatic surface of spleen', 0.035, 0.025, 0.015],
        ['Hilum of spleen', 0, -0.045, 0.045], 'Splenic vein']},
    ],
  },
  thymus: {
    title: 'T-cell maturation',
    short: 'T-cell maturation',
    description: 'Immature cells from bone marrow enter the thymus. Selected T cells mature there and leave to join the immune system.',
    source: openStax + '21-1-anatomy-of-the-lymphatic-and-immune-systems',
    legend: [[violet, 'Immature cells'], [teal, 'Mature T cells']],
    landmarks: {'From bone marrow': [0, 0.30, 0.07], 'To circulation': [0, -0.30, 0.08]},
    routes: ['Left thymus lobe', 'Right thymus lobe'].flatMap(lobe => [
      {color: violet, mode: 'pulse', stops: ['From bone marrow', [lobe, 0, 0.10, 0.02], lobe]},
      {color: teal, mode: 'pulse', delay: 0.5, stops: [lobe, [lobe, 0, -0.09, 0.02], 'To circulation']},
    ]),
  },
  aorta: {
    title: 'Aortic pulse and systemic flow',
    short: 'Aortic pulse',
    description: 'Each beat sends blood from the left ventricle into the ascending aorta, around the arch, and down the descending aorta. Branches carry blood to other regions.',
    source: openStax + '20-5-circulatory-pathways',
    legend: [[red, 'Oxygen-rich blood']],
    landmarks: {'To lower body': ['Aorta', 0, -0.31, -0.01]},
    routes: [{color: red, mode: 'pulse', duration: 5 / 6, stops: [
      ['Heart', 0, 0.015, 0.015], ['Aorta', 0, 0.17, 0.04], ['Aorta', 0, 0.21, -0.015],
      ['Aorta', 0, 0.11, -0.045], ['Aorta', 0, -0.18, -0.025], 'To lower body',
    ]}],
  },
  placenta: {
    title: 'Maternal–fetal exchange',
    short: 'Placental exchange',
    description: 'The umbilical arteries carry fetal blood to the placenta and the umbilical vein returns it. Oxygen and nutrients cross from maternal blood, and wastes cross back, across the placental barrier.',
    source: openStax + '28-2-embryonic-development',
    legend: [[violet, 'Maternal circulation'], [blue, 'Fetal blood to placenta'], [red, 'Fetal blood returning'],
      [teal, 'Oxygen and nutrients'], [gold, 'Waste products']],
    landmarks: {'Fetal side': ['Umbilical cord', 0.16, 0.12, 0.08], 'Maternal side': ['Basal plate', -0.30, 0.09, -0.055]},
    routes: [
      {color: violet, stops: ['Maternal side', ['Basal plate', -0.10, 0.055, -0.04],
        ['Basal plate', 0.015, -0.06, -0.04], ['Maternal side', 0, -0.15, 0]]},
      {color: blue, stops: ['Fetal side', ['Umbilical artery', 0.005, 0.045, 0.035],
        ['Placenta vessels', 0.07, 0.015, 0.05]]},
      {color: red, stops: [['Placenta vessels', 0.07, 0.015, 0.05],
        ['Umbilical vein', -0.025, -0.02, 0.03], ['Fetal side', 0.015, -0.035, 0.025]]},
      {color: teal, mode: 'pulse', count: 4, tube: false,
        stops: [['Basal plate', -0.05, 0.045, -0.025], ['Placenta vessels', 0.045, 0.025, 0.045]]},
      {color: gold, mode: 'pulse', count: 4, tube: false, delay: 0.5,
        stops: [['Placenta vessels', 0.045, -0.01, 0.06], ['Basal plate', -0.05, 0.01, -0.01]]},
    ],
  },
};
