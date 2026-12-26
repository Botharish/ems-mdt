// Mirrors the lists in config.lua.
const entries = (rows, ...keys) => rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index]])));

export const meta = {
  department: { name: 'ASMD', full: '' },
  ratings: false,
  tasks: false,
  statuses: entries([
    ['available', 'Available', 'AVAILABLE', 'green'], ['er_duty', 'ER duty', 'ER_DUTY', 'red'], ['scouting', 'Scouting', '10-15', 'blue'],
    ['break', 'Break', '10-5', 'amber'], ['on_call', 'On call', '10-97', 'plum'],
  ], 'code', 'label', 'tag', 'tone'),
  priorities: entries([[1, 'Critical', 'red'], [2, 'Urgent', 'amber'], [3, 'Routine', 'blue']], 'value', 'label', 'tone'),
  callStates: entries([['assigned', 'Assigned', 'grey'], ['en_route', 'En route', 'blue'], ['on_scene', 'On scene', 'amber'], ['transporting', 'Transporting', 'plum']], 'code', 'label', 'tone'),
  outcomes: entries([
    ['treated', 'Treated on scene', true], ['transported', 'Transported to ER', true], ['deceased', 'Deceased', true],
    ['refused', 'Patient refused care', false], ['false_alarm', 'False alarm', false], ['cancelled', 'Cancelled', false],
  ], 'code', 'label', 'rewarded'),
  reportTypes: entries([['incident', 'Incident'], ['treatment', 'Treatment'], ['surgery', 'Surgery'], ['transport', 'Transport'], ['death', 'Death certificate']], 'code', 'label'),
  leaveTypes: entries([['casual', 'Casual'], ['sick', 'Sick'], ['emergency', 'Emergency'], ['vacation', 'Vacation']], 'code', 'label'),
  awardTypes: entries([
    ['life_saver', 'Life Saver', 'red'], ['medic_month', 'Medic of the Month', 'amber'], ['excellence', 'Clinical Excellence', 'blue'],
    ['team_player', 'Team Player', 'green'], ['long_service', 'Long Service', 'plum'],
  ], 'code', 'label', 'tone'),
  courtStatuses: entries([['scheduled', 'Scheduled', 'blue'], ['in_session', 'In session', 'amber'], ['adjourned', 'Adjourned', 'plum'], ['closed', 'Closed', 'grey']], 'code', 'label', 'tone'),
  metrics: entries([
    ['calls_completed', 'Calls completed'], ['reports_filed', 'Reports filed'], ['revives', 'Patients revived'],
    ['duty_minutes', 'Minutes on duty'],
  ], 'key', 'label'),
  trainingModules: entries([
    ['radio', 'Radio and dispatch', 'Codes, call signs and clear reports on the radio.', ['Set your status in the tablet', 'Attach to a call and update its state', 'Close a call with the right outcome']],
    ['triage', 'Triage and assessment', 'Decide who needs help first.', ['Check scene safety', 'Assess airway, breathing and circulation', 'Set the call priority']],
    ['cpr', 'CPR and revival', 'Bring back an unconscious patient.', ['Confirm the patient is unconscious', 'Start compressions', 'Use the medikit and confirm a pulse']],
    ['trauma', 'Wounds and trauma', 'Stop bleeding and stabilise fractures.', ['Find the injury', 'Apply bandages', 'Stabilise before moving the patient']],
    ['driving', 'Emergency driving', 'Get there fast without a second crash.', ['Use lights and sirens correctly', 'Clear junctions safely', 'Load and unload a patient']],
    ['reports', 'Reports and records', 'Write reports that hold up in court.', ['File a treatment report', 'Link it to the right call', 'Correct a returned report']],
  ], 'key', 'label', 'description', 'steps'),
  jobGuide: entries([
    ['Start of shift', 'clock', ['Clock in at the duty board, then open the tablet.', 'Set your status to Available so dispatch counts you.', 'Check Notification and Mail for anything from leadership.']],
    ['Taking a call', 'siren', ['Open Active Dispatch and attach to an uncovered call.', 'Set the route, then change the state to En route.', 'Change to On scene when you arrive. Scene safety comes first.', 'Close the call with the right outcome and file a report.']],
    ['Radio codes', 'radio', ['10-4: message received', '10-5: on break', '10-15: scouting', '10-52: ambulance needed', '10-97: on a call or on scene']],
    ['Treating patients', 'pulse', ['Introduce yourself and say what you are about to do.', 'Treat the most critical patient first, no matter who they are.', 'Stay neutral at crime scenes. Wait for police to secure the area.']],
    ['Getting promoted', 'trend', ['Complete the missions for your rank and keep a clean conduct record.', 'Request an exam in Promotion Board once every requirement is met.', 'Pass the exam, then leadership confirms the promotion.']],
    ['Conduct', 'shield', ['Never refuse treatment for personal reasons.', 'Do not share patient details outside the department.', 'Request leave before a long absence.']],
  ], 'title', 'icon', 'points'),
  promotion: { MissionCompletion: 80, PassMark: 70, QuestionsPerExam: 10, MinutesPerExam: 12, RetryHours: 24 },
};
