-- Promotion Board: requirements, exam requests, the exam itself and leadership decisions.

local OPEN = { 'requested', 'scheduled', 'in_progress', 'passed' }
local CLOSED = { 'failed', 'rejected', 'promoted' }
local SUBMIT_GRACE = 15   -- seconds after the time limit
local STARTED_AT = MDT.now()

local sessions = {}   -- [exam id] = { profileId, startedAt, endsAt, key = { correct 0-based option per question } }
local requesting = {} -- [profile id] = true while a request is being saved

-- ───────────────────────── Shapes ─────────────────────────

local function examRows(rows)
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.profile_id
        if row.examiner_id then ids[#ids + 1] = row.examiner_id end
    end
    local people, list = MDT.staffMap(ids), {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            id = row.id,
            staff = people[row.profile_id],
            fromGrade = row.from_grade,
            targetGrade = row.target_grade,
            targetLabel = MDT.gradeLabel(row.target_grade),
            status = row.status,
            scheduledAt = row.scheduled_at,
            score = row.score,
            examiner = row.examiner_id and people[row.examiner_id] or nil,
            note = row.note ~= '' and row.note or nil,
            createdAt = row.created_at,
        }
    end
    return list
end

-- The medic's open exam. An exam for an old rank is closed first.
function MDT.openExam(profileId)
    local row = MySQL.single.await('SELECT * FROM ems_mdt_exams WHERE profile_id = ? AND status IN (?) ORDER BY id DESC LIMIT 1',
        { profileId, OPEN })
    if not row then return nil end
    local staff = MDT.getStaff(profileId)
    if staff and staff.grade ~= row.from_grade then
        -- Only if it is still open: a leader may be confirming this very promotion right now.
        sessions[row.id] = nil
        MySQL.update.await("UPDATE ems_mdt_exams SET status = 'rejected', note = ?, updated_at = ? WHERE id = ? AND status IN (?)",
            { 'The rank changed before this exam was finished.', MDT.now(), row.id, OPEN })
        return nil
    end
    return examRows({ row })[1]
end

-- ───────────────────────── Requirements ─────────────────────────

-- The top rank has nobody above it to confirm a promotion, so it is not reached by exam.
local function nextRank(grade)
    local entry = MDT.nextGrade(grade)
    return entry and MDT.nextGrade(entry.grade) and entry or nil
end

local function requirements(profile, target)
    local state = MDT.missionState(profile)
    local completion = state.total > 0 and state.completion or 100
    local strikes = tonumber(MySQL.scalar.await(
        "SELECT COUNT(*) FROM ems_mdt_conduct WHERE profile_id = ? AND type = 'strike' AND active = 1", { profile.id })) or 0
    local list = {
        { key = 'missions', label = 'Mission completion', current = completion, target = Config.Promotion.MissionCompletion,
          unit = '%', done = completion >= Config.Promotion.MissionCompletion },
        { key = 'conduct', label = 'Active strikes', current = strikes, target = 0, unit = '', done = strikes == 0 },
    }
    local met = true
    for _, entry in ipairs(list) do met = met and entry.done end
    return list, met
end

-- When the medic may ask again after a failed or rejected exam at this rank, or nil.
local function retryAt(profile)
    local last = MySQL.scalar.await([[SELECT MAX(updated_at) FROM ems_mdt_exams
        WHERE profile_id = ? AND from_grade = ? AND status IN ('failed', 'rejected')]], { profile.id, profile.grade })
    local at = last and tonumber(last) + Config.Promotion.RetryHours * 3600
    return at and at > MDT.now() and at or nil
end

MDT.register('promotion:overview', function(ctx)
    local profile = ctx.profile
    local target = nextRank(profile.grade)
    local exam = MDT.openExam(profile.id)
    local list, met = {}, false
    if target then list, met = requirements(profile, target) end
    local wait = retryAt(profile)
    return {
        current = { grade = profile.grade, label = MDT.gradeLabel(profile.grade) },
        next = target and { grade = target.grade, label = target.label } or nil,
        requirements = list,
        eligible = target ~= nil and met and not exam and not wait,
        retryAt = wait,
        exam = exam,
        history = examRows(MySQL.query.await('SELECT * FROM ems_mdt_exams WHERE profile_id = ? AND status IN (?) ORDER BY id DESC LIMIT 20',
            { profile.id, CLOSED })),
    }
end)

local function createRequest(profile)
    local target = nextRank(profile.grade)
    if not target then MDT.fail('There is no exam for a higher rank.') end
    if MDT.openExam(profile.id) then MDT.fail('You already have an open exam.') end
    if retryAt(profile) then
        MDT.fail(('You can request a new exam %d hours after the last one.'):format(Config.Promotion.RetryHours))
    end
    local _, met = requirements(profile, target)
    if not met then MDT.fail('You do not meet every requirement yet.') end
    local id = MySQL.insert.await([[INSERT INTO ems_mdt_exams (profile_id, from_grade, target_grade, status, created_at, updated_at)
        VALUES (?, ?, ?, 'requested', ?, ?)]], { profile.id, profile.grade, target.grade, MDT.now(), MDT.now() })
    MDT.notify(MDT.leaderIds(profile.id), {
        kind = 'promotion', page = 'progression', child = 'promotions',
        title = ('%s requested an exam'):format(profile.name), body = ('For the rank of %s.'):format(target.label),
    })
    MDT.pushAll('promotion')
    return { id = id }
end

MDT.register('promotion:request', function(ctx)
    local id = ctx.profile.id
    if requesting[id] then MDT.fail('Your request is already being sent.') end
    requesting[id] = true
    local ok, result = pcall(createRequest, ctx.profile)
    requesting[id] = nil
    if not ok then error(result, 0) end
    return result
end)

MDT.register('promotion:board', function()
    return examRows(MySQL.query.await([[SELECT * FROM ems_mdt_exams WHERE status IN (?)
        ORDER BY scheduled_at IS NULL, scheduled_at ASC, created_at ASC LIMIT 100]], { OPEN }))
end)

-- ───────────────────────── Taking the exam ─────────────────────────

local function shuffled(count)
    local order = {}
    for i = 1, count do order[i] = i end
    for i = count, 2, -1 do
        local j = math.random(i)
        order[i], order[j] = order[j], order[i]
    end
    return order
end

-- Returns the questions for the client and the answer key that stays on the server.
local function buildExam()
    local questions, key = {}, {}
    local order = shuffled(#ExamQuestions)
    for i = 1, math.min(Config.Promotion.QuestionsPerExam, #ExamQuestions) do
        local source = ExamQuestions[order[i]]
        local options = {}
        for position, original in ipairs(shuffled(#source.options)) do
            options[position] = source.options[original]
            if original == source.answer then key[i] = position - 1 end
        end
        questions[i] = { text = source.text, options = options }
    end
    return questions, key
end

-- Closes a running exam once. Returns false if it was already closed.
local function finishExam(examId, profileId, status, score, note)
    sessions[examId] = nil
    local changed = MySQL.update.await([[UPDATE ems_mdt_exams SET status = ?, score = ?, note = ?, updated_at = ?
        WHERE id = ? AND status = 'in_progress']], { status, score, note, MDT.now(), examId })
    if changed == 0 then return false end
    if status == 'passed' then
        local staff = MDT.getStaff(profileId)
        MDT.notify(MDT.leaderIds(profileId), {
            kind = 'promotion', page = 'progression', child = 'promotions',
            title = ('%s passed the promotion exam'):format(staff and staff.name or 'A medic'),
            body = ('Score: %d%%. Confirm the promotion to finish it.'):format(score),
        })
    end
    MDT.pushAll('promotion')
    return true
end

local function requireOwnExam(ctx, value)
    local row = MySQL.single.await('SELECT * FROM ems_mdt_exams WHERE id = ? AND profile_id = ?', { MDT.id(value), ctx.profile.id })
    return row or MDT.fail('This exam does not exist.')
end

MDT.register('promotion:start', function(ctx, data)
    local exam = requireOwnExam(ctx, data.id)
    local session = sessions[exam.id]
    if session and MDT.now() - session.startedAt < 10 then MDT.fail('Your exam has already started.') end
    if exam.status == 'in_progress' then
        finishExam(exam.id, ctx.profile.id, 'failed', 0, 'The exam was left before it was finished.')
        MDT.fail('You left this exam before finishing it, so it counts as failed.')
    end
    if exam.status ~= 'scheduled' then MDT.fail('This exam is not scheduled.') end
    if exam.from_grade ~= ctx.profile.grade then MDT.fail('Your rank changed, so this exam is no longer valid.') end
    local now = MDT.now()
    if exam.scheduled_at > now then MDT.fail('Your exam has not opened yet.') end

    local questions, key = buildExam()
    local endsAt = now + Config.Promotion.MinutesPerExam * 60
    sessions[exam.id] = { profileId = ctx.profile.id, startedAt = now, endsAt = endsAt, key = key }
    local changed = MySQL.update.await([[UPDATE ems_mdt_exams SET status = 'in_progress', started_at = ?, updated_at = ?
        WHERE id = ? AND status = 'scheduled']], { now, now, exam.id })
    if changed == 0 then
        sessions[exam.id] = nil
        MDT.fail('This exam is no longer open.')
    end
    MDT.pushAll('promotion')
    return { id = exam.id, questions = questions, endsAt = endsAt }
end)

MDT.register('promotion:submit', function(ctx, data)
    local exam = requireOwnExam(ctx, data.id)
    local session = sessions[exam.id]
    if exam.status ~= 'in_progress' or not session then MDT.fail('This exam is no longer open.') end
    sessions[exam.id] = nil

    local passMark = Config.Promotion.PassMark
    if MDT.now() > session.endsAt + SUBMIT_GRACE then
        finishExam(exam.id, ctx.profile.id, 'failed', 0, 'Time ran out.')
        return { score = 0, passed = false, passMark = passMark }
    end

    -- Unanswered questions are null, so the list can arrive with gaps.
    local answers = type(data.answers) == 'table' and data.answers or {}
    local correct = 0
    for i, right in ipairs(session.key) do
        if tonumber(answers[i] or answers[tostring(i)]) == right then correct = correct + 1 end
    end
    local score = math.floor(correct / #session.key * 100 + 0.5)
    local passed = score >= passMark
    finishExam(exam.id, ctx.profile.id, passed and 'passed' or 'failed', score, '')
    return { score = score, passed = passed, passMark = passMark }
end)

-- Exams that run out of time without being submitted.
CreateThread(function()
    while true do
        Wait(30000)
        local expired = {}
        for examId, session in pairs(sessions) do
            if MDT.now() > session.endsAt + SUBMIT_GRACE then expired[examId] = session.profileId end
        end
        for examId, profileId in pairs(expired) do
            local ok, err = pcall(function()
                if finishExam(examId, profileId, 'failed', 0, 'Time ran out.') then
                    MDT.notify(profileId, { kind = 'promotion', page = 'promotion', child = 'exam',
                        title = 'Your promotion exam ran out of time', body = 'It counts as failed.' })
                end
            end)
            if not ok then print(('^1[ems_mdt] Closing exam %s failed: %s^7'):format(examId, tostring(err))) end
        end
    end
end)

-- The answer key is lost on a restart, so exams that were running can no longer be marked.
-- They count as failed, but without the waiting time because it was not the medic's fault.
CreateThread(function()
    while not MDT.ready do Wait(500) end
    MySQL.update.await([[UPDATE ems_mdt_exams SET status = 'failed', score = 0, note = ?, updated_at = ?
        WHERE status = 'in_progress' AND started_at < ?]],
        { 'The server restarted during this exam.', MDT.now() - Config.Promotion.RetryHours * 3600, STARTED_AT })
end)

-- ───────────────────────── Leadership ─────────────────────────

MDT.register('promotion:manage', { leader = true }, function()
    local result = { requested = {}, scheduled = {}, passed = {} }
    for _, exam in ipairs(examRows(MySQL.query.await('SELECT * FROM ems_mdt_exams WHERE status IN (?) ORDER BY created_at ASC', { OPEN }))) do
        local list = result[exam.status == 'in_progress' and 'scheduled' or exam.status]
        list[#list + 1] = exam
    end
    result.recent = examRows(MySQL.query.await('SELECT * FROM ems_mdt_exams WHERE status IN (?) ORDER BY updated_at DESC LIMIT 15', { CLOSED }))
    return result
end)

-- The exam and its medic, or stops the request if this leader may not decide about them.
local function requireManagedExam(ctx, value)
    local exam = MySQL.single.await('SELECT * FROM ems_mdt_exams WHERE id = ?', { MDT.id(value) })
    if not exam then MDT.fail('This exam does not exist.') end
    local staff = MDT.requireStaff(exam.profile_id)
    MDT.requireManage(ctx, staff)
    return exam, staff
end

MDT.register('promotion:schedule', { leader = true }, function(ctx, data)
    local exam, staff = requireManagedExam(ctx, data.id)
    local now = MDT.now()
    local at = MDT.int(data.at, 'The exam time', 1, 2147483647)
    if at < now - 300 then MDT.fail('Choose a time that is not in the past.') end
    if at > now + 30 * 86400 then MDT.fail('Choose a time within the next 30 days.') end
    local changed = MySQL.update.await([[UPDATE ems_mdt_exams SET status = 'scheduled', scheduled_at = ?, examiner_id = ?, updated_at = ?
        WHERE id = ? AND status IN ('requested', 'scheduled')]], { at, ctx.profile.id, now, exam.id })
    if changed == 0 then MDT.fail('This exam can no longer be scheduled.') end
    MDT.notify(staff.id, {
        kind = 'promotion', page = 'promotion', child = 'exam', title = 'Your promotion exam is scheduled',
        body = ('For the rank of %s. Open My exam to see when it starts.'):format(MDT.gradeLabel(exam.target_grade)),
    })
    MDT.log(ctx.profile, 'Scheduled an exam', staff.id, os.date('%d %b %Y, %H:%M', at))
    MDT.pushAll('promotion')
end)

MDT.register('promotion:reject', { leader = true }, function(ctx, data)
    local exam, staff = requireManagedExam(ctx, data.id)
    local note = MDT.str(data.note, 'The reason', 255)
    local changed = MySQL.update.await([[UPDATE ems_mdt_exams SET status = 'rejected', note = ?, examiner_id = ?, updated_at = ?
        WHERE id = ? AND status IN ('requested', 'scheduled', 'passed')]], { note, ctx.profile.id, MDT.now(), exam.id })
    if changed == 0 then MDT.fail('This exam can no longer be rejected.') end
    MDT.notify(staff.id, { kind = 'promotion', page = 'promotion', child = 'exam', title = 'Your promotion exam was rejected', body = note })
    MDT.log(ctx.profile, 'Rejected an exam', staff.id, note)
    MDT.pushAll('promotion')
end)

MDT.register('promotion:promote', { leader = true }, function(ctx, data)
    local exam, staff = requireManagedExam(ctx, data.id)
    if exam.target_grade >= ctx.profile.grade then MDT.fail('You can only promote to a rank below your own.') end
    if staff.grade ~= exam.from_grade then MDT.fail('Their rank changed after this exam. Reject it so they can request a new one.') end
    if not MDT.find(MDT.grades(), 'grade', exam.target_grade) then MDT.fail('That rank no longer exists.') end

    -- Claim the exam first so two leaders cannot promote the same medic twice.
    local changed = MySQL.update.await("UPDATE ems_mdt_exams SET status = 'promoted', examiner_id = ?, updated_at = ? WHERE id = ? AND status = 'passed'",
        { ctx.profile.id, MDT.now(), exam.id })
    if changed == 0 then MDT.fail('Only a passed exam can be promoted.') end
    local ok, err = pcall(MDT.setGrade, staff, exam.target_grade)
    if not ok then
        MySQL.update.await("UPDATE ems_mdt_exams SET status = 'passed' WHERE id = ?", { exam.id })
        error(err, 0)
    end

    local label = MDT.gradeLabel(exam.target_grade)
    MDT.notify(staff.id, { kind = 'promotion', page = 'promotion', child = 'overview',
        title = ('You were promoted to %s'):format(label), body = ('Confirmed by %s.'):format(ctx.profile.name) })
    MDT.log(ctx.profile, 'Promoted a medic', staff.id, ('%s to %s'):format(MDT.gradeLabel(exam.from_grade), label))
    MDT.pushAll('promotion')
    MDT.pushAll('units')
end)
