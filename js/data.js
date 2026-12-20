// Getaway: game content. Districts, jobs, crew, inspectors, fronts, gear and events.
(function (G) {
  'use strict';
  const GA = G.GA = {};

  GA.SKILLS = [
    { k: 'plan', name: 'Planning', short: 'PLN' },
    { k: 'tech', name: 'Tech', short: 'TEC' },
    { k: 'drive', name: 'Driving', short: 'DRV' },
    { k: 'muscle', name: 'Muscle', short: 'MSC' },
    { k: 'stealth', name: 'Stealth', short: 'STL' },
  ];

  // District types. wealth and patrol are 1–5; fill is the map colour.
  GA.DTYPES = {
    financial: { name: 'Financial district', wealth: 5, patrol: 4, fill: '#1d2a44' },
    oldtown: { name: 'Old town', wealth: 3, patrol: 3, fill: '#2a2438' },
    docks: { name: 'Docks', wealth: 2, patrol: 2, fill: '#1b2b30' },
    industrial: { name: 'Industrial zone', wealth: 1, patrol: 1, fill: '#24261f' },
    suburbs: { name: 'Suburbs', wealth: 3, patrol: 2, fill: '#1f2b24' },
    market: { name: 'Market quarter', wealth: 2, patrol: 2, fill: '#2d2520' },
    strip: { name: 'Casino strip', wealth: 4, patrol: 3, fill: '#33203a' },
    campus: { name: 'University', wealth: 2, patrol: 2, fill: '#20283a' },
    airport: { name: 'Airport', wealth: 4, patrol: 5, fill: '#262a33' },
  };
  GA.DTYPE_MIX = ['financial', 'financial', 'oldtown', 'oldtown', 'oldtown', 'docks', 'docks', 'industrial', 'industrial', 'industrial', 'suburbs', 'suburbs', 'suburbs', 'market', 'market', 'market', 'strip', 'campus', 'airport'];

  GA.DISTRICT_NAMES = ['Ashgate', 'Bellmoor', 'Copperline', 'Dunmore', 'Eastwick', 'Foxhollow', 'Greyharbour', 'Halden', 'Ironside', 'Juniper Hill', 'Kestrel Bay', 'Lanternside', 'Millbrook', 'Northvale', 'Old Quay', 'Pennyroyal', 'Queensbridge', 'Ravenmarket', 'Saltworks', 'Tanner’s Row', 'Upper Cross', 'Vinegar Lane', 'Westmere', 'Yardley'];

  // Job templates. Skill weights say which skills count; size is the crew needed [min, max].
  // pay is in dollars [low, high]; diff is 0–100; heat and ev are how much attention a clean job draws.
  GA.JOBS = [
    { id: 'till', name: 'Corner shop till', tier: 1, types: ['market', 'suburbs', 'campus', 'industrial'], pay: [2000, 5000], diff: 15, size: [1, 2], w: { muscle: 1, drive: 1 }, heat: 4, ev: 6, desc: 'Fast and crude. Barely worth the risk, but it keeps the lights on.' },
    { id: 'pawn', name: 'Pawn shop safe', tier: 1, types: ['market', 'oldtown', 'docks'], pay: [6000, 12000], diff: 25, size: [1, 2], w: { tech: 1, stealth: 1 }, heat: 5, ev: 6, desc: 'An old safe after closing time. Quiet work for steady hands.' },
    { id: 'warehouse', name: 'Warehouse cargo', tier: 2, types: ['docks', 'industrial'], pay: [15000, 30000], diff: 35, size: [2, 3], w: { drive: 1, muscle: 1, plan: 0.5 }, heat: 7, ev: 8, desc: 'A container of electronics nobody will miss until Monday.' },
    { id: 'payroll', name: 'Payroll van', tier: 2, types: ['industrial', 'docks', 'campus'], pay: [25000, 45000], diff: 45, size: [2, 3], w: { drive: 1.2, muscle: 1, plan: 0.6 }, heat: 10, ev: 10, desc: 'Friday wages, a predictable route and a bored driver.' },
    { id: 'jewel', name: 'Jewellery store', tier: 3, types: ['oldtown', 'financial', 'strip'], pay: [40000, 80000], diff: 55, size: [2, 4], w: { stealth: 1, tech: 1, plan: 0.7 }, heat: 12, ev: 12, desc: 'Glass cases, a motion sensor and a fence who pays forty cents on the dollar.' },
    { id: 'gallery', name: 'Art gallery', tier: 3, types: ['oldtown', 'campus'], pay: [60000, 110000], diff: 62, size: [2, 4], w: { plan: 1.2, stealth: 1, tech: 0.6 }, heat: 14, ev: 12, desc: 'One small painting, one very rich private buyer.' },
    { id: 'casino', name: 'Casino cage', tier: 4, types: ['strip'], pay: [120000, 220000], diff: 72, size: [3, 5], w: { plan: 1.2, tech: 1, stealth: 0.8, muscle: 0.5 }, heat: 18, ev: 15, desc: 'Count-room cash on fight night. Cameras everywhere.' },
    { id: 'armoured', name: 'Armoured truck', tier: 4, types: ['financial', 'industrial', 'suburbs'], pay: [150000, 260000], diff: 76, size: [3, 5], w: { drive: 1.2, muscle: 1.2, plan: 0.8 }, heat: 22, ev: 16, desc: 'Two guards, a steel box and four minutes before backup arrives.' },
    { id: 'crypto', name: 'Exchange server room', tier: 4, types: ['financial', 'campus'], pay: [130000, 240000], diff: 74, size: [2, 3], w: { tech: 1.6, stealth: 0.8, plan: 0.6 }, heat: 14, ev: 14, desc: 'Cold wallets on a rack behind a badge reader.' },
    { id: 'bank', name: 'Bank vault', tier: 5, types: ['financial'], pay: [300000, 520000], diff: 86, size: [4, 6], w: { plan: 1.3, tech: 1.2, drive: 0.8, muscle: 0.8, stealth: 0.6 }, heat: 30, ev: 20, desc: 'The big one. A time lock, a vault door and every police unit in the city.' },
    { id: 'cargo', name: 'Airport bullion', tier: 5, types: ['airport'], pay: [350000, 600000], diff: 88, size: [4, 6], w: { plan: 1.3, drive: 1.2, tech: 1, stealth: 0.8 }, heat: 32, ev: 20, desc: 'Gold in transit, a forged manifest and a hangar with one way out.' },
  ];

  GA.APPROACHES = [
    { id: 'quiet', name: 'Quiet', desc: 'In and out unseen. Stealth and tech count double. Low heat, but an alarm halves the take.', mult: { stealth: 2, tech: 1.5 }, heat: 0.6, ev: 0.8, hurt: 0.3, pay: 1 },
    { id: 'loud', name: 'Loud', desc: 'Masks, speed and fear. Muscle and driving count double. More heat and more injuries, but nobody stops you.', mult: { muscle: 2, drive: 1.5 }, heat: 1.6, ev: 1.1, hurt: 1.6, pay: 1.1 },
    { id: 'con', name: 'Con', desc: 'Forged papers and a good story. Planning counts triple. Least heat, but it falls apart without intel.', mult: { plan: 3 }, heat: 0.4, ev: 0.7, hurt: 0.2, pay: 0.85, needIntel: true },
  ];

  // Fronts launder dirty money: cap dollars a week; take is the share they keep.
  GA.FRONTS = [
    { id: 'laundromat', name: 'Laundromat', cost: 30000, cap: 15000, take: 0.15, desc: 'Coin machines that turn a good profit on paper.' },
    { id: 'carwash', name: 'Car wash', cost: 70000, cap: 32000, take: 0.15, desc: 'Cash business, no stock, nobody counts the cars.' },
    { id: 'restaurant', name: 'Restaurant', cost: 140000, cap: 65000, take: 0.18, desc: 'Busy every night, at least in the books.' },
    { id: 'club', name: 'Nightclub', cost: 280000, cap: 140000, take: 0.2, desc: 'Door money, bar money and a VIP room for meetings.' },
  ];

  GA.GEAR = [
    { id: 'tools', name: 'Professional tools', cost: 15000, bonus: { tech: 1 }, desc: 'Drills, bump keys and a stethoscope that actually works.' },
    { id: 'car', name: 'Tuned getaway car', cost: 25000, bonus: { drive: 1 }, desc: 'Plain grey outside, a rally engine inside.' },
    { id: 'jammer', name: 'Signal jammer', cost: 40000, bonus: { tech: 1, stealth: 1 }, desc: 'Cuts phones, alarms and the police radio for ninety seconds.' },
    { id: 'disguises', name: 'Uniforms and disguises', cost: 30000, bonus: { plan: 1, stealth: 1 }, desc: 'Courier jackets, hi-vis vests and a convincing badge.' },
    { id: 'gym', name: 'Boxing gym membership', cost: 12000, bonus: { muscle: 1 }, desc: 'The crew gets harder to argue with.' },
  ];

  GA.FIRST = ['Ada', 'Bram', 'Cass', 'Dev', 'Elif', 'Finn', 'Gia', 'Hugo', 'Ines', 'Jonah', 'Kira', 'Lev', 'Mara', 'Nico', 'Odile', 'Pax', 'Quinn', 'Rosa', 'Sol', 'Tamsin', 'Uri', 'Vera', 'Wes', 'Xan', 'Yara', 'Zed', 'Bea', 'Cole', 'Dina', 'Emil'];
  GA.LAST = ['Ashby', 'Brandt', 'Corrigan', 'Duval', 'Eckert', 'Faro', 'Gale', 'Holm', 'Ivers', 'Jansen', 'Kowal', 'Lund', 'Marlow', 'Novak', 'Orr', 'Petrov', 'Quist', 'Reyes', 'Sato', 'Thorne', 'Ulrich', 'Vance', 'Wren', 'Yilmaz', 'Zane'];
  GA.NICKS = ['Spanner', 'Ghost', 'Wheels', 'Professor', 'Moth', 'Brick', 'Whisper', 'Lucky', 'Fuse', 'Magpie', 'Tin', 'Duke', 'Static', 'Cricket', 'Smoke', 'Needle'];

  // Inspectors. Traits change how they hunt you.
  GA.INSPECTORS = [
    { name: 'Inspector Halvorsen', trait: 'forensic', note: 'Reads a crime scene like a book. Gets far more out of botched jobs.' },
    { name: 'Inspector Okafor', trait: 'relentless', note: 'Never drops a case. Evidence never goes cold on her desk.' },
    { name: 'Inspector Brandão', trait: 'auditor', note: 'Follows the money. Audits suspicious businesses.' },
    { name: 'Inspector Kessler', trait: 'corruptible', note: 'Has gambling debts. Might listen to an offer.' },
    { name: 'Inspector Moreau', trait: 'undercover', note: 'Runs informants. Your new recruits are her favourite targets.' },
    { name: 'Inspector Sandoval', trait: 'tactical', note: 'Leads raids herself. When she comes, she comes hard.' },
    { name: 'Inspector Lindqvist', trait: 'patient', note: 'Slow, careful and almost never wrong.' },
  ];
  GA.TRAITS = {
    forensic: 'Forensics', relentless: 'Relentless', auditor: 'Follows the money', corruptible: 'Corruptible',
    undercover: 'Runs informants', tactical: 'Raid leader', patient: 'Patient',
  };

  // Events: each has a condition and options. Effects are applied by the simulation (see sim.js).
  // Text may use {m} for a crew member's name, {i} for an inspector and {d} for a district.
  GA.EVENTS = [
    { id: 'nephew', title: 'Family business', text: '{m}’s nephew wants in. He is keen, cheap and talks a lot in bars.', need: 'member',
      opts: [{ t: 'Take him on', fx: 'recruitNephew' }, { t: 'Tell him to go back to school', fx: 'loyaltyUp' }] },
    { id: 'bribe', title: 'A quiet word', text: '{i} sends a message through a lawyer: for $40,000 a few files could go missing.', need: 'corruptible',
      opts: [{ t: 'Pay $40,000', fx: 'payBribe', cost: 40000 }, { t: 'Ignore it', fx: 'none' }, { t: 'Record the offer and leak it', fx: 'leakBribe' }] },
    { id: 'marked', title: 'Marked bills', text: 'The fence says some of last week’s notes are marked. Spending them is a risk.', need: 'dirty',
      opts: [{ t: 'Burn a third of the dirty cash', fx: 'burnThird' }, { t: 'Sell them to a launderer at half value', fx: 'sellHalf' }, { t: 'Risk it', fx: 'riskMarked' }] },
    { id: 'rival', title: 'Rival crew', text: 'Another crew has started hitting targets in {d}. The police are blaming you.', need: 'district',
      opts: [{ t: 'Tip off the police about them', fx: 'tipRival' }, { t: 'Offer to split the city', fx: 'splitRival' }, { t: 'Do nothing', fx: 'rivalHeat' }] },
    { id: 'cracking', title: 'Cracking', text: '{m} cannot sleep. They want a bigger cut or they want out.', need: 'stressed',
      opts: [{ t: 'Pay a $15,000 bonus', fx: 'bonus', cost: 15000 }, { t: 'Send them to the coast for a month', fx: 'vacation' }, { t: 'Tell them to hold it together', fx: 'pressure' }] },
    { id: 'press', title: 'Front page', text: 'The Evening Courier runs a story on the “Phantom Crew”. The mayor promises results.', need: 'alert',
      opts: [{ t: 'Lie low for a while', fx: 'laylowAll' }, { t: 'Send the paper a cheeky letter', fx: 'cheeky' }] },
    { id: 'insider', title: 'Inside man', text: 'A security guard in {d} offers floor plans and shift times for $20,000.', need: 'bigjob',
      opts: [{ t: 'Buy the plans', fx: 'buyIntel', cost: 20000 }, { t: 'Too risky', fx: 'none' }] },
    { id: 'witness', title: 'A witness', text: 'A shop owner saw {m}’s face during the last job and is talking to the police.', need: 'recentJob',
      opts: [{ t: 'Pay for them to move abroad ($25,000)', fx: 'witnessPay', cost: 25000 }, { t: 'Let it go', fx: 'witnessLet' }] },
    { id: 'cuts', title: 'Budget cuts', text: 'City hall cuts the police overtime budget. Patrols will be thin for a month.', need: 'any',
      opts: [{ t: 'Good news', fx: 'patrolCut' }] },
    { id: 'crackdown', title: 'Crackdown', text: 'After a bad week in the news the police chief creates a task force.', need: 'highAlert',
      opts: [{ t: 'Understood', fx: 'taskForce' }] },
    { id: 'fence', title: 'Greedy fence', text: 'Your fence wants a bigger share: from now on he keeps an extra 10%.', need: 'any',
      opts: [{ t: 'Accept', fx: 'fenceAccept' }, { t: 'Find a new fence (two weeks of chaos)', fx: 'fenceNew' }] },
    { id: 'snitch', title: 'Rat in the walls', text: 'Too many raids land in the right place. Someone may be talking.', need: 'informant',
      opts: [{ t: 'Feed each member a different false story', fx: 'testRat' }, { t: 'Trust the crew', fx: 'trustCrew' }] },
    { id: 'shark', title: 'Old debts', text: 'A loan shark says {m} owes him $30,000 from years ago.', need: 'member',
      opts: [{ t: 'Pay $30,000', fx: 'payShark', cost: 30000 }, { t: 'Refuse', fx: 'refuseShark' }] },
    { id: 'election', title: 'Election night', text: 'The city votes for a new mayor. One candidate promises “zero tolerance”, the other wants to cut police spending.', need: 'any', once: true,
      opts: [{ t: 'Quietly fund the soft candidate ($50,000)', fx: 'fundSoft', cost: 50000 }, { t: 'Stay out of politics', fx: 'electionRoll' }] },
    { id: 'lawyer', title: 'A good lawyer', text: 'A disbarred defence lawyer offers her services on retainer.', need: 'noLawyer',
      opts: [{ t: 'Hire her ($3,500 a week)', fx: 'hireLawyer' }, { t: 'Not now', fx: 'none' }] },
  ];

  GA.WEEKS = 52;
  GA.GOAL = 1000000;
})(typeof window !== 'undefined' ? window : globalThis);
