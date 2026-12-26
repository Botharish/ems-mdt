Config = {}

-- ───────────────────────── Basics ─────────────────────────
Config.Job = 'ambulance'          -- ESX job that can use the tablet
Config.Command = 'emsmdt'         -- chat command that opens it
Config.Key = 'F10'                -- default key (players can rebind it in GTA settings)
Config.PublicCallCommand = 'callems' -- /callems <message>, usable by everyone. false = off
Config.PublicCallCooldown = 60    -- seconds between two /callems from the same player

Config.Department = {
    name = 'ASMD',
    full = '',                    -- optional long name, shown in the tablet footer
}

-- Who sees the Leadership sections.
-- A grade counts as leadership if its name is listed, or its number is MinGrade or higher.
Config.Leadership = {
    GradeNames = { 'boss' },
    MinGrade = false,             -- e.g. 11, or false to go by name only
}

-- Multi-job script (its resource name and its table have the same name),
-- so off-duty medics stay on the roster. false = off
Config.MultiJobTable = 'marlon_jobsystem'

-- ───────────────────────── Status codes ─────────────────────────
-- tone = colour in the UI: green, red, blue, amber, plum, grey
Config.Statuses = {
    { code = 'available', label = 'Available', tag = 'AVAILABLE', tone = 'green' },
    { code = 'er_duty',   label = 'ER duty',   tag = 'ER_DUTY',   tone = 'red' },
    { code = 'scouting',  label = 'Scouting',  tag = '10-15',     tone = 'blue' },
    { code = 'break',     label = 'Break',     tag = '10-5',      tone = 'amber' },
    { code = 'on_call',   label = 'On call',   tag = '10-97',     tone = 'plum' },
}

-- ───────────────────────── Dispatch ─────────────────────────
Config.Priorities = {
    { value = 1, label = 'Critical', tone = 'red' },
    { value = 2, label = 'Urgent',   tone = 'amber' },
    { value = 3, label = 'Routine',  tone = 'blue' },
}

Config.CallStates = {
    { code = 'assigned',     label = 'Assigned',     tone = 'grey' },
    { code = 'en_route',     label = 'En route',     tone = 'blue' },
    { code = 'on_scene',     label = 'On scene',     tone = 'amber' },
    { code = 'transporting', label = 'Transporting', tone = 'plum' },
}

-- rewarded = this outcome counts as a completed call for the responders
Config.CallOutcomes = {
    { code = 'treated',     label = 'Treated on scene',     rewarded = true },
    { code = 'transported', label = 'Transported to ER',    rewarded = true },
    { code = 'deceased',    label = 'Deceased',             rewarded = true },
    { code = 'refused',     label = 'Patient refused care', rewarded = false },
    { code = 'false_alarm', label = 'False alarm',          rewarded = false },
    { code = 'cancelled',   label = 'Cancelled',            rewarded = false },
}

-- true = revived patients are asked to rate their medic.
-- false = patients are not asked, and the Dashboard shows "Coming soon".
Config.RatingPrompt = false

-- true = daily tasks (kind 'task' below) count.
-- false = they do not count, and the Dashboard shows "Coming soon".
Config.DailyTasks = false

-- ───────────────────────── Desk ─────────────────────────
Config.ReportTypes = {
    { code = 'incident',  label = 'Incident' },
    { code = 'treatment', label = 'Treatment' },
    { code = 'surgery',   label = 'Surgery' },
    { code = 'transport', label = 'Transport' },
    { code = 'death',     label = 'Death certificate' },
}

Config.LeaveTypes = {
    { code = 'casual',    label = 'Casual' },
    { code = 'sick',      label = 'Sick' },
    { code = 'emergency', label = 'Emergency' },
    { code = 'vacation',  label = 'Vacation' },
}
Config.LeaveDaysPerMonth = 6

Config.AwardTypes = {
    { code = 'life_saver',   label = 'Life Saver',          tone = 'red' },
    { code = 'medic_month',  label = 'Medic of the Month',  tone = 'amber' },
    { code = 'excellence',   label = 'Clinical Excellence', tone = 'blue' },
    { code = 'team_player',  label = 'Team Player',         tone = 'green' },
    { code = 'long_service', label = 'Long Service',        tone = 'plum' },
}

Config.CourtStatuses = {
    { code = 'scheduled',  label = 'Scheduled',  tone = 'blue' },
    { code = 'in_session', label = 'In session', tone = 'amber' },
    { code = 'adjourned',  label = 'Adjourned',  tone = 'plum' },
    { code = 'closed',     label = 'Closed',     tone = 'grey' },
}

-- ───────────────────────── Tasks and missions ─────────────────────────
-- task    = resets every day
-- mission = counts from the day you reached your current rank, needed for promotion
-- These are loaded into the database once. After that, edit them in Manage Progression.
Config.Metrics = {
    { key = 'calls_completed', label = 'Calls completed' },
    { key = 'reports_filed',   label = 'Reports filed' },
    { key = 'revives',         label = 'Patients revived' },
    { key = 'duty_minutes',    label = 'Minutes on duty' },
}

Config.Missions = {
    { key = 'task_calls',      kind = 'task',    label = 'Answer the radio',   description = 'Complete 3 dispatch calls today.',         metric = 'calls_completed', target = 3 },
    { key = 'task_report',     kind = 'task',    label = 'Keep the paperwork', description = 'File 2 medical reports today.',            metric = 'reports_filed',   target = 2 },
    { key = 'task_duty',       kind = 'task',    label = 'Full shift',         description = 'Stay on duty for 90 minutes today.',       metric = 'duty_minutes',    target = 90 },
    { key = 'task_revive',     kind = 'task',    label = 'Back from the edge', description = 'Revive 2 patients today.',                 metric = 'revives',         target = 2 },
    { key = 'mission_calls',   kind = 'mission', label = 'First responder',    description = 'Complete 40 dispatch calls at your rank.', metric = 'calls_completed', target = 40 },
    { key = 'mission_reports', kind = 'mission', label = 'On the record',      description = 'File 25 medical reports at your rank.',    metric = 'reports_filed',   target = 25 },
    { key = 'mission_revives', kind = 'mission', label = 'Life saver',         description = 'Revive 30 patients at your rank.',         metric = 'revives',         target = 30 },
    { key = 'mission_duty',    kind = 'mission', label = 'Always on call',     description = 'Spend 20 hours on duty at your rank.',     metric = 'duty_minutes',    target = 1200 },
}

-- ───────────────────────── Promotion ─────────────────────────
Config.Promotion = {
    MissionCompletion = 80,       -- percent of missions done at the current rank
    PassMark = 70,                -- percent
    QuestionsPerExam = 10,
    MinutesPerExam = 12,
    RetryHours = 24,              -- wait after a failed or rejected exam
}

-- ───────────────────────── Cadet training ─────────────────────────
Config.CadetMaxGrade = 0          -- grades up to this are enrolled as cadets automatically
Config.TrainingModules = {
    { key = 'radio', label = 'Radio and dispatch', description = 'Codes, call signs and clear reports on the radio.',
      steps = { 'Set your status in the tablet', 'Attach to a call and update its state', 'Close a call with the right outcome' } },
    { key = 'triage', label = 'Triage and assessment', description = 'Decide who needs help first.',
      steps = { 'Check scene safety', 'Assess airway, breathing and circulation', 'Set the call priority' } },
    { key = 'cpr', label = 'CPR and revival', description = 'Bring back an unconscious patient.',
      steps = { 'Confirm the patient is unconscious', 'Start compressions', 'Use the medikit and confirm a pulse' } },
    { key = 'trauma', label = 'Wounds and trauma', description = 'Stop bleeding and stabilise fractures.',
      steps = { 'Find the injury', 'Apply bandages', 'Stabilise before moving the patient' } },
    { key = 'driving', label = 'Emergency driving', description = 'Get there fast without a second crash.',
      steps = { 'Use lights and sirens correctly', 'Clear junctions safely', 'Load and unload a patient' } },
    { key = 'reports', label = 'Reports and records', description = 'Write reports that hold up in court.',
      steps = { 'File a treatment report', 'Link it to the right call', 'Correct a returned report' } },
}

-- ───────────────────────── Job guide ─────────────────────────
-- icon = clock, siren, radio, pulse, trend or shield
Config.JobGuide = {
    { title = 'Start of shift', icon = 'clock', points = {
        'Clock in at the duty board, then open the tablet.',
        'Set your status to Available so dispatch counts you.',
        'Check Notification and Mail for anything from leadership.',
    } },
    { title = 'Taking a call', icon = 'siren', points = {
        'Open Active Dispatch and attach to an uncovered call.',
        'Set the route, then change the state to En route.',
        'Change to On scene when you arrive. Scene safety comes first.',
        'Close the call with the right outcome and file a report.',
    } },
    { title = 'Radio codes', icon = 'radio', points = {
        '10-4: message received',
        '10-5: on break',
        '10-15: scouting',
        '10-52: ambulance needed',
        '10-97: on a call or on scene',
    } },
    { title = 'Treating patients', icon = 'pulse', points = {
        'Introduce yourself and say what you are about to do.',
        'Treat the most critical patient first, no matter who they are.',
        'Stay neutral at crime scenes. Wait for police to secure the area.',
    } },
    { title = 'Getting promoted', icon = 'trend', points = {
        'Complete the missions for your rank and keep a clean conduct record.',
        'Request an exam in Promotion Board once every requirement is met.',
        'Pass the exam, then leadership confirms the promotion.',
    } },
    { title = 'Conduct', icon = 'shield', points = {
        'Never refuse treatment for personal reasons.',
        'Do not share patient details outside the department.',
        'Request leave before a long absence.',
    } },
}
